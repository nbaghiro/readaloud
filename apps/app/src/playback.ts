import type { Document, Sentence, SentenceRef } from "@readaloud/core/document";
import type {
    LibraryItem,
    ReadingSettings,
    SectionSelection,
    SkipSettings,
} from "@readaloud/core/library-sync";
import type { NarrationAudio, NarrationRequest, UtteranceTiming } from "@readaloud/core/narration";
import { settingsVersion } from "@readaloud/core/narration-version";
import { progressFraction, timeline, type Timeline } from "@readaloud/core/progress";
import {
    nextSection,
    nextSentence,
    previousSection,
    previousSentence,
    readingOrder,
    REFERENCES_SECTION_ID,
    resolveAfter,
    sectionSentences,
    sentenceIndex,
    type OrderedSentence,
} from "@readaloud/core/reading-order";
import { selectedSections } from "@readaloud/core/sections";
import { isServiceError } from "@readaloud/core/service-error";
import { isSkipped } from "@readaloud/core/skip";
import {
    SPEECH_VERSION,
    spokenSentence,
    wordAt,
    type SpokenSentence,
} from "@readaloud/core/speech";
import { WORDS_PER_MINUTE } from "@readaloud/core/timing";
import * as Haptics from "expo-haptics";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { Narrate, type QueueItem } from "../modules/narrate/narrate.ts";
import { narrateErrorCode, narrateErrorMessage } from "../modules/narrate/narrate-error.ts";
import { backend } from "./backend.ts";
import { progressFor, saveProgress, subscribeLibrary } from "./library.ts";
import { artworkFile } from "./now-playing-artwork.ts";
import { readSettings, updateSettings } from "./settings.ts";

/**
 * What's being read: the document, the sentence and word the voice is on, and whether it's
 * playing. Screens read it with `usePlayback`; the narrate module does the playing. Each selected
 * section is rendered (in parts of up to 60 sentences) the first time it's needed, loaded at the
 * current sentence, and the next parts are rendered and appended while it plays. When the part
 * holding the start isn't rendered yet, a few sentences from the start are rendered first so the
 * voice starts at once, and the rest of the part follows them.
 *
 * Onboarding plays its sample page as a sample session: the voice, speed and citation skipping
 * come from the session instead of the account's settings, and nothing is saved to progress.
 */

export type PlaybackStatus = "idle" | "preparing" | "playing" | "paused" | "ended";

export type PlaybackState = {
    documentId: string | null;
    document: Document | null;
    item: Pick<LibraryItem, "title" | "byline" | "coverUri" | "pageCount"> | null;
    selection: SectionSelection;
    at: SentenceRef | null;
    /** The shown word being spoken in the current sentence, when the voice reports one. */
    word: { span: number; word: number } | null;
    /** Share of the current sentence already spoken, 0 to 1. */
    into: number;
    status: PlaybackStatus;
    error: string | null;
};

const IDLE: PlaybackState = {
    documentId: null,
    document: null,
    item: null,
    selection: {},
    at: null,
    word: null,
    into: 0,
    status: "idle",
    error: null,
};

const PART_SIZE = 60;
/** Sentences rendered first when the part holding the start isn't ready. */
const LEAD_SIZE = 4;
const LOOKAHEAD = 2;
/** The module's rule: a step back this far into a sentence restarts it. */
const RESTART_AFTER_MS = 1500;
const SAVE_EVERY_MS = 2000;

let state: PlaybackState = IDLE;
const listeners = new Set<() => void>();

export type SampleSettings = Pick<ReadingSettings, "voiceId" | "speed" | "skip">;

/** The sample session's own settings, while one is open. */
let sample: SampleSettings | null = null;

/** The settings playback follows: the account's, or a sample session's over them. */
function activeSettings(): ReadingSettings {
    const settings = readSettings();
    return sample === null ? settings : { ...settings, ...sample };
}

function set(patch: Partial<PlaybackState>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
    start();
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function usePlayback(): PlaybackState {
    return useSyncExternalStore(subscribe, () => state);
}

export function playbackState(): PlaybackState {
    return state;
}

// ---- Words per minute, measured from each voice's renders -------------------------------------

const measured = new Map<string, { words: number; ms: number }>();
/** The rate each voice's clocks use, taken from the measurement when playback loads. */
const adopted = new Map<string, number>();

function measuredRate(voiceId: string): number {
    const sample = measured.get(voiceId);
    if (sample === undefined || sample.ms < 20_000) return WORDS_PER_MINUTE;
    return Math.round((sample.words / sample.ms) * 60_000);
}

/**
 * The voice's speaking rate at 1x, measured from what it has rendered, 165 until then. It only
 * moves when playback loads, so the clocks don't jump back while the voice is speaking.
 */
export function wordsPerMinute(voiceId: string): number {
    return adopted.get(voiceId) ?? WORDS_PER_MINUTE;
}

function measure(voiceId: string, words: number, ms: number): void {
    const sample = measured.get(voiceId) ?? { words: 0, ms: 0 };
    measured.set(voiceId, { words: sample.words + words, ms: sample.ms + ms });
}

// ---- Derived data, cached by identity ---------------------------------------------------------

let lineCache: {
    doc: Document;
    selection: SectionSelection;
    skips: SkipSettings;
    line: Timeline;
} | null = null;

/** The reading order with word counts for the document, selection and skips. */
export function playbackTimeline(
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
): Timeline {
    if (
        lineCache === null ||
        lineCache.doc !== doc ||
        lineCache.selection !== selection ||
        lineCache.skips !== skips
    ) {
        lineCache = { doc, selection, skips, line: timeline(doc, selection, skips) };
    }
    return lineCache.line;
}

let indexCache: { doc: Document; index: Map<string, OrderedSentence> } | null = null;

function indexOf(doc: Document): Map<string, OrderedSentence> {
    if (indexCache === null || indexCache.doc !== doc) {
        indexCache = { doc, index: sentenceIndex(doc) };
    }
    return indexCache.index;
}

function toRef(entry: OrderedSentence | SentenceRef): SentenceRef {
    return { sectionId: entry.sectionId, blockId: entry.blockId, sentenceId: entry.sentenceId };
}

// ---- The queue --------------------------------------------------------------------------------

type Utterance = { id: string; sentence: Sentence; text: string; pauseAfterMs: number };

type Part = {
    sectionId: string;
    /** `S3` or `S3#2`; the narration cache's section id. */
    partId: string;
    title: string;
    utterances: Utterance[];
};

/** Where the next item starts: a part in `queue.parts`, and an utterance in it. */
type Next = { part: number; from: number };

type Queued = {
    part: Part;
    next: Next;
    key: string;
    audio: NarrationAudio;
    timings: Map<string, UtteranceTiming>;
};

type Queue = {
    /** The load that built it. A fill for another load never adds to it. */
    mine: number;
    signature: string;
    voiceId: string;
    engineVoiceId: string;
    citations: boolean;
    parts: Part[];
    items: Queued[];
    spoken: Map<string, SpokenSentence>;
};

let queue: Queue | null = null;
/** Bumped by every load, so work for an earlier load stops when it finds it's out of date. */
let generation = 0;
/** Whether the load in flight, or the wait for the next part, plays when it's ready. */
let autoplayPending = false;
/** The queue ran out before the next part was ready; play it as soon as it's appended. */
let waiting = false;

function renderSkips(skips: SkipSettings): SkipSettings {
    // Captions, footnotes and headers are rendered and played past, so switching them is instant.
    return { ...skips, captions: false, footnotes: false, headers: false };
}

function sectionTitle(doc: Document, sectionId: string): string {
    if (sectionId === REFERENCES_SECTION_ID) return "References";
    const section = doc.sections.find((candidate) => candidate.id === sectionId);
    if (section === undefined) return "";
    return section.number === "" ? section.title : `${section.number} ${section.title}`;
}

function buildParts(doc: Document, selection: SectionSelection, skips: SkipSettings): Part[] {
    const ids = selectedSections(doc, selection).map((section) => section.id);
    if (!skips.references && doc.references.length > 0) ids.push(REFERENCES_SECTION_ID);
    const parts: Part[] = [];
    for (const sectionId of ids) {
        const order = sectionSentences(doc, sectionId, renderSkips(skips));
        const utterances: Utterance[] = [];
        order.forEach((entry, index) => {
            const text = spokenSentence(entry.sentence, skips).text;
            if (text === "") return;
            const next = order[index + 1];
            const pauseAfterMs =
                entry.sentence.role === "heading"
                    ? 800
                    : next === undefined || next.blockId !== entry.blockId
                      ? 500
                      : 250;
            utterances.push({ id: entry.sentenceId, sentence: entry.sentence, text, pauseAfterMs });
        });
        const title = sectionTitle(doc, sectionId);
        for (let i = 0; i < utterances.length; i += PART_SIZE) {
            const n = i / PART_SIZE + 1;
            parts.push({
                sectionId,
                partId: n === 1 ? sectionId : `${sectionId}#${n}`,
                title,
                utterances: utterances.slice(i, i + PART_SIZE),
            });
        }
    }
    return parts;
}

function skipList(queued: Pick<Queued, "part">, skips: SkipSettings): string[] {
    return queued.part.utterances
        .filter((utterance) => isSkipped(utterance.sentence, skips))
        .map((utterance) => utterance.id);
}

/** Utterances `from` to `to` of a part, rendered and cached as their own piece. */
function slicePart(part: Part, from: number, to: number): Part {
    const first = part.utterances[from];
    if ((from === 0 && to >= part.utterances.length) || first === undefined) return part;
    return {
        ...part,
        partId: `${part.partId}@${first.id}`,
        utterances: part.utterances.slice(from, to),
    };
}

function after(parts: readonly Part[], partIndex: number, upTo: number): Next {
    const part = parts[partIndex];
    return part === undefined || upTo >= part.utterances.length
        ? { part: partIndex + 1, from: 0 }
        : { part: partIndex, from: upTo };
}

function signatureOf(
    documentId: string,
    voiceId: string,
    engineVoiceId: string,
    selection: SectionSelection,
    skips: SkipSettings,
): string {
    return JSON.stringify([
        documentId,
        voiceId,
        engineVoiceId,
        selection,
        skips.citations,
        skips.references,
    ]);
}

type Voicing = Pick<Queue, "voiceId" | "engineVoiceId" | "citations">;

function requestFor(doc: Document, part: Part, voicing: Voicing): NarrationRequest {
    const utterances = part.utterances.map(({ id, text, pauseAfterMs }) => ({
        id,
        text,
        pauseAfterMs,
    }));
    return {
        documentId: doc.id,
        sectionId: part.partId,
        voiceId: voicing.voiceId,
        settingsVersion: settingsVersion({
            speechVersion: SPEECH_VERSION,
            citations: voicing.citations,
            engineVoiceId: voicing.engineVoiceId,
            utterances,
        }),
        utterances,
    };
}

/** The engine voice behind a slot, from the voices service, so the cache key follows it. */
async function engineVoiceFor(voiceId: string): Promise<string> {
    const voices = await backend.voices.list();
    const voice =
        voices.find((candidate) => candidate.id === voiceId && candidate.available) ??
        voices.find((candidate) => candidate.available);
    return voice?.engineVoiceId ?? voice?.id ?? voiceId;
}

async function renderPart(doc: Document, part: Part, voicing: Voicing) {
    const audio = await backend.narration.render(requestFor(doc, part, voicing));
    const voiceId = voicing.voiceId;
    const words = part.utterances.reduce(
        (sum, utterance) => sum + utterance.text.split(" ").length,
        0,
    );
    measure(voiceId, words, audio.durationMs);
    return audio;
}

/**
 * The estimated time at 1x before the item's first sentence in its section, and the section's
 * length, from word counts. Now Playing shows the whole section with them, though only a few
 * parts of it are rendered at a time.
 */
function sectionEstimate(
    queued: Queued,
    parts: readonly Part[],
    voiceId: string,
    skips: SkipSettings,
): { sectionOffsetMs: number; sectionMs: number } {
    const msPerWord = 60_000 / wordsPerMinute(voiceId);
    const firstId = queued.part.utterances[0]?.id;
    let offset = 0;
    let total = 0;
    let before = true;
    for (const part of parts) {
        if (part.sectionId !== queued.part.sectionId) continue;
        for (const utterance of part.utterances) {
            if (utterance.id === firstId) before = false;
            if (isSkipped(utterance.sentence, skips)) continue;
            const ms = utterance.text.split(" ").length * msPerWord + utterance.pauseAfterMs;
            total += ms;
            if (before) offset += ms;
        }
    }
    return { sectionOffsetMs: Math.round(offset), sectionMs: Math.round(total) };
}

function queueItem(queued: Queued, q: Queue, skips: SkipSettings): QueueItem {
    return {
        key: queued.key,
        sectionId: queued.part.sectionId,
        audioFile: queued.audio.audioFile,
        utterances: queued.audio.utterances,
        skip: skipList(queued, skips),
        title: queued.part.title,
        ...sectionEstimate(queued, q.parts, q.voiceId, skips),
    };
}

function toQueued(part: Part, audio: NarrationAudio, next: Next): Queued {
    return {
        part,
        next,
        key: audio.key,
        audio,
        timings: new Map(audio.utterances.map((timing) => [timing.id, timing])),
    };
}

/** The part holding `at`, and the utterance to start on: `at`, or the next one that's read. */
function startPoint(
    parts: readonly Part[],
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
    at: SentenceRef | null,
): { partIndex: number; utteranceId: string } | null {
    const order = readingOrder(doc, selection, skips);
    const index = resolveAfter(doc, order, at);
    const from = index < 0 ? [] : order.slice(index);
    for (const entry of from) {
        const partIndex = parts.findIndex((part) =>
            part.utterances.some((utterance) => utterance.id === entry.sentenceId),
        );
        if (partIndex >= 0) return { partIndex, utteranceId: entry.sentenceId };
    }
    const first = parts[0]?.utterances[0];
    return first === undefined ? null : { partIndex: 0, utteranceId: first.id };
}

function failed(error: unknown): string {
    if (isServiceError(error)) return error.message;
    return narrateErrorMessage(error);
}

/**
 * The first item to queue: the part holding the start, or, when that part isn't rendered yet, a
 * few sentences from the start so the voice begins at once.
 */
async function firstItem(
    doc: Document,
    parts: readonly Part[],
    partIndex: number,
    utteranceId: string,
    voicing: Voicing,
): Promise<Queued> {
    const part = parts[partIndex] as Part;
    const cached = await backend.narration.cached(requestFor(doc, part, voicing));
    if (cached !== null) return toQueued(part, cached, { part: partIndex + 1, from: 0 });
    const from = Math.max(
        0,
        part.utterances.findIndex((utterance) => utterance.id === utteranceId),
    );
    const upTo = from + LEAD_SIZE;
    const lead = slicePart(part, from, upTo);
    const audio = await renderPart(doc, lead, voicing);
    return toQueued(lead, audio, after(parts, partIndex, upTo));
}

/** Renders the part holding `at`, loads it into the player and keeps the next parts coming. */
async function load(at: SentenceRef | null, autoplay: boolean): Promise<void> {
    const doc = state.document;
    if (doc === null) return;
    const mine = ++generation;
    const settings = activeSettings();
    applied = settings;
    adopted.set(settings.voiceId, measuredRate(settings.voiceId));
    autoplayPending = autoplay;
    waiting = false;
    const skips = settings.skip;
    set({ status: "preparing", error: null });
    try {
        const voicing: Voicing = {
            voiceId: settings.voiceId,
            engineVoiceId: await engineVoiceFor(settings.voiceId),
            citations: skips.citations,
        };
        const selection = state.selection;
        const parts = buildParts(doc, selection, skips);
        const start = startPoint(parts, doc, selection, skips, at);
        if (start === null) {
            set({ status: "idle", error: "There's nothing in this paper to read aloud." });
            return;
        }
        const queued = await firstItem(doc, parts, start.partIndex, start.utteranceId, voicing);
        if (mine !== generation) return;
        const spoken = new Map<string, SpokenSentence>();
        for (const part of parts) {
            for (const utterance of part.utterances) {
                spoken.set(utterance.id, spokenSentence(utterance.sentence, skips));
            }
        }
        const next: Queue = {
            mine,
            signature: signatureOf(
                doc.id,
                voicing.voiceId,
                voicing.engineVoiceId,
                selection,
                skips,
            ),
            ...voicing,
            parts,
            items: [queued],
            spoken,
        };
        queue = next;
        const item = state.item;
        const autoplayNow = autoplayPending;
        await Narrate.load({
            queue: [queueItem(queued, next, skips)],
            start: { key: queued.key, utteranceId: start.utteranceId },
            rate: settings.speed,
            nowPlaying: {
                title: item?.title ?? doc.title,
                artist: item?.byline ?? doc.byline,
                artworkFile: null,
            },
            autoplay: autoplayNow,
        });
        if (mine !== generation) {
            // Replaced while the module was loading: don't let this load play on.
            if (autoplayNow && state.status !== "playing") Narrate.pause().catch(() => undefined);
            return;
        }
        // Paused, or played, from the app, the lock screen or the headphones while it loaded.
        if (autoplayPending !== autoplayNow) {
            await (autoplayPending ? Narrate.play() : Narrate.pause());
            if (mine !== generation) return;
        }
        const playing = autoplayPending;
        backend.narration.played(queued.key).catch(() => undefined);
        const sentence = indexOf(doc).get(start.utteranceId);
        if (playing) listeningSince ??= Date.now();
        set({
            status: playing ? "playing" : "paused",
            ...(sentence !== undefined ? { at: toRef(sentence), word: null, into: 0 } : {}),
        });
        artworkFile(item?.coverUri ?? null)
            .then((file) => {
                if (mine !== generation || file === null) return;
                return Narrate.setNowPlaying({
                    title: item?.title ?? doc.title,
                    artist: item?.byline ?? doc.byline,
                    artworkFile: file,
                });
            })
            .catch(() => undefined);
        // Settings changed while this load was rendering are applied now.
        applySettings();
        fill(mine);
    } catch (error) {
        if (mine !== generation) return;
        set({ status: "idle", error: failed(error) });
    }
}

let filling: { mine: number; promise: Promise<void> } | null = null;
let fillAgain = false;

/**
 * Keeps `LOOKAHEAD` parts queued after the one playing. Only one fill runs at a time: a call
 * while one is running asks it to look again when it's done, so the same part is never rendered
 * twice at once.
 */
function fill(mine: number): void {
    if (filling !== null && filling.mine === mine) {
        fillAgain = true;
        return;
    }
    const run = async () => {
        do {
            fillAgain = false;
            await fillOnce(mine);
        } while (fillAgain && mine === generation);
    };
    const promise = run()
        .catch((error: unknown) => {
            if (mine === generation && waiting) {
                waiting = false;
                autoplayPending = false;
                set({ status: "paused", error: failed(error) });
            }
        })
        .finally(() => {
            if (filling?.promise === promise) filling = null;
        });
    filling = { mine, promise };
}

async function fillOnce(mine: number): Promise<void> {
    const doc = state.document;
    while (doc !== null && queue !== null && queue.mine === mine && mine === generation) {
        const q = queue;
        const holding = state.at === null ? null : queuedHolding(state.at.sentenceId);
        const current = holding === null ? 0 : q.items.indexOf(holding);
        const ahead = q.items.length - 1 - current;
        const last = q.items[q.items.length - 1];
        if (last === undefined || (ahead >= LOOKAHEAD && !waiting)) return;
        const whole = q.parts[last.next.part];
        if (whole === undefined) return;
        // The rest of a part after a lead comes in growing pieces (4, 16, 64 sentences), so each
        // is rendered before the audio in front of it runs out, even at 4x.
        const from = last.next.from;
        const to = from === 0 ? whole.utterances.length : from + last.part.utterances.length * 4;
        const part = slicePart(whole, from, to);
        const audio = await renderPart(doc, part, q);
        if (queue !== q || mine !== generation) return;
        const queued = toQueued(part, audio, after(q.parts, last.next.part, to));
        q.items.push(queued);
        await Narrate.append([queueItem(queued, q, activeSettings().skip)]);
        if (queue !== q || mine !== generation || !waiting) continue;
        if (!autoplayPending) {
            // Paused while it waited: the next part is ready, and stays paused.
            waiting = false;
            set({ status: "paused" });
            continue;
        }
        await Narrate.play();
        waiting = false;
        if (queue !== q || mine !== generation) return;
        listeningSince ??= Date.now();
        set({ status: "playing", error: null });
        applySettings();
    }
}

/** The queued item that plays `sentenceId`, or null. */
function queuedHolding(sentenceId: string): Queued | null {
    return (
        queue?.items.find((queued) =>
            queued.part.utterances.some((utterance) => utterance.id === sentenceId),
        ) ?? null
    );
}

function loaded(): boolean {
    return queue !== null && state.status !== "idle" && state.status !== "preparing";
}

/** Whether parts of the selection are still to be rendered after the last one queued. */
function moreToCome(): boolean {
    const last = queue?.items[queue.items.length - 1];
    return queue !== null && last !== undefined && last.next.part < queue.parts.length;
}

// ---- Progress ---------------------------------------------------------------------------------

let lastSave = 0;
let listeningSince: number | null = null;

function saveNow(extra: { finished?: boolean } = {}): void {
    const doc = state.document;
    if (doc === null || state.documentId === null || sample !== null) return;
    const now = Date.now();
    const listenedMs = listeningSince === null ? 0 : now - listeningSince;
    listeningSince = state.status === "playing" ? now : null;
    lastSave = now;
    const line = playbackTimeline(doc, state.selection, activeSettings().skip);
    try {
        saveProgress(state.documentId, {
            at: state.at,
            fraction: extra.finished ? 1 : progressFraction(line, state.at),
            listenedMs,
            sections: state.selection,
            opened: true,
            ...(extra.finished !== undefined ? { finished: extra.finished } : {}),
        });
    } catch {
        // Signed out mid-play; nothing to save to.
    }
}

function saveSoon(): void {
    if (Date.now() - lastSave >= SAVE_EVERY_MS) saveNow();
}

// ---- Events from the module and from settings -------------------------------------------------

let started = false;
/** The settings the player is using. Only moves on once a change has been acted on. */
let applied: ReadingSettings | null = null;

function applySettings(): void {
    let next: ReadingSettings;
    try {
        next = activeSettings();
    } catch {
        return;
    }
    const before = applied;
    // While nothing is loaded, the next load reads the settings itself.
    if (before === null || !loaded()) return;
    applied = next;
    if (before.speed !== next.speed) Narrate.setRate(next.speed).catch(() => undefined);
    const reload =
        before.voiceId !== next.voiceId ||
        before.skip.citations !== next.skip.citations ||
        before.skip.references !== next.skip.references;
    if (reload) {
        load(state.at, state.status === "playing").catch(() => undefined);
        return;
    }
    if (JSON.stringify(before.skip) !== JSON.stringify(next.skip) && queue !== null) {
        for (const queued of queue.items) {
            Narrate.setSkips(queued.key, skipList(queued, next.skip)).catch(() => undefined);
        }
    }
}

function start(): void {
    if (started) return;
    started = true;
    Narrate.addListener("utterance", (event) => {
        const doc = state.document;
        // While a load prepares, the place stays where the new queue will start, though the old
        // one may still be playing.
        if (doc === null || state.status === "preparing") return;
        const entry = indexOf(doc).get(event.utteranceId);
        if (entry === undefined) return;
        set({ at: toRef(entry), word: null, into: 0 });
        saveSoon();
        fill(generation);
    });
    Narrate.addListener("word", (event) => {
        if (state.status === "preparing" || state.at?.sentenceId !== event.utteranceId) return;
        const timing = queue?.items
            .find((queued) => queued.key === event.key)
            ?.timings.get(event.utteranceId);
        const word = timing?.words[event.wordIndex];
        const spoken = queue?.spoken.get(event.utteranceId);
        if (word === undefined || spoken === undefined) return;
        const found = wordAt(spoken.words, word.start);
        set({
            word: found?.source ?? null,
            into: timing === undefined ? 0 : event.wordIndex / Math.max(1, timing.words.length),
        });
    });
    Narrate.addListener("itemChange", (event) => {
        backend.narration.played(event.key).catch(() => undefined);
        if (state.status !== "preparing") fill(generation);
    });
    Narrate.addListener("state", (event) => {
        if (state.status === "preparing") {
            // A pause or play from the lock screen, the headphones, a call or an unplug decides
            // whether the load in flight, or the wait for the next part, plays when it's ready.
            if (event.reason === "user" || event.reason === "queueEnd") return;
            if (event.state === "paused") autoplayPending = false;
            else if (event.state === "playing") autoplayPending = true;
            return;
        }
        // At the end, a pause from the lock screen has nothing to pause.
        const remotePause = event.state === "paused" && event.reason === "remote";
        if (state.status === "ended" && remotePause) return;
        if (event.state === "playing") {
            listeningSince ??= Date.now();
            set({ status: "playing", error: null });
        } else if (event.state === "paused") {
            set({ status: "paused" });
            saveNow();
        } else if (event.state === "ended" && moreToCome()) {
            // The next part isn't ready yet: wait for it rather than finishing the paper.
            const next = nextSentence(order(), state.at);
            waiting = true;
            autoplayPending = true;
            set({
                status: "preparing",
                word: null,
                into: 0,
                ...(next !== null ? { at: next } : {}),
            });
            fill(generation);
        } else if (event.state === "ended") {
            set({ status: "ended", word: null });
            saveNow({ finished: true });
        } else if (event.state === "idle") {
            set({ status: "idle", word: null });
        }
    });
    Narrate.addListener("remote", (event) => {
        if (event.atEnd === true) {
            // Play at the end of the queue: wait for the next part, or start the paper over.
            if (state.status === "preparing") autoplayPending = true;
            else play();
            return;
        }
        if (event.command !== "rate" || event.value === undefined) return;
        if (sample !== null) {
            setSampleSettings({ speed: event.value });
            return;
        }
        try {
            // The module has changed the rate; keep the setting, and so the sheet, in step.
            updateSettings({ speed: event.value });
        } catch {
            // Signed out.
        }
    });
    Narrate.addListener("error", (event) => set({ error: event.message }));
    AppState.addEventListener("change", (next) => {
        if (next !== "active") saveNow();
    });
    try {
        applied = activeSettings();
    } catch {
        applied = null;
    }
    subscribeLibrary(applySettings);
}

// ---- Actions ----------------------------------------------------------------------------------

function firstRef(
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
): SentenceRef | null {
    const entry = readingOrder(doc, selection, skips)[0];
    return entry === undefined ? null : toRef(entry);
}

/** `at`, or where reading carries on from it when it isn't read with this selection. */
function resolved(
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
    at: SentenceRef | null,
): SentenceRef | null {
    const order = readingOrder(doc, selection, skips);
    const entry = order[resolveAfter(doc, order, at)];
    return entry === undefined ? at : toRef(entry);
}

/**
 * Makes `doc` the paper being read, at its saved place, unless another paper is playing and
 * `force` isn't set. Returns whether it's now the current paper. With `sample`, it's a sample
 * session that plays with those settings and saves nothing.
 */
export function openDocument(
    doc: Document,
    item: PlaybackState["item"],
    options: { force?: boolean; at?: SentenceRef; sample?: SampleSettings } = {},
): boolean {
    start();
    const isSample = options.sample !== undefined;
    // The same paper may come back as a new object once it has left the memory cache.
    if (
        state.documentId === doc.id &&
        state.document?.modelVersion === doc.modelVersion &&
        (sample !== null) === isSample
    ) {
        if (options.at !== undefined) jumpTo(options.at);
        return true;
    }
    if (state.documentId !== null && state.status === "playing" && !options.force) return false;
    if (state.documentId !== null && state.documentId !== doc.id) saveNow();
    sample = options.sample ?? null;
    listeningSince = null;
    generation += 1;
    queue = null;
    waiting = false;
    Narrate.stop().catch(() => undefined);
    const progress = progressFor(doc.id);
    const selection = progress?.sections ?? {};
    const skips = activeSettings().skip;
    const index = indexOf(doc);
    const saved = progress?.at ?? null;
    const at =
        options.at ??
        (saved !== null && index.has(saved.sentenceId)
            ? resolved(doc, selection, skips, saved)
            : firstRef(doc, selection, skips));
    state = { ...IDLE, documentId: doc.id, document: doc, item, selection, at };
    set({});
    if (isSample) return true;
    try {
        saveProgress(doc.id, { opened: true, finished: false, ...(at !== null ? { at } : {}) });
    } catch {
        // Not signed in.
    }
    return true;
}

export function play(): void {
    start();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    if (state.status === "preparing") {
        autoplayPending = true;
        return;
    }
    if (state.status === "paused" && queue !== null) {
        Narrate.play().catch((error: unknown) => {
            // The queue played to its end before the next part came: load from here.
            if (narrateErrorCode(error) === "ERR_NARRATE_EMPTY") {
                load(state.at, true).catch(() => undefined);
            } else {
                set({ error: failed(error) });
            }
        });
        return;
    }
    if (state.status === "ended") {
        const doc = state.document;
        const at = doc === null ? null : firstRef(doc, state.selection, activeSettings().skip);
        set({ at });
        load(at, true).catch(() => undefined);
        return;
    }
    load(state.at, true).catch(() => undefined);
}

export function pause(): void {
    // A load in flight, or the wait for the next part, finishes paused. A reload (a new voice,
    // say) keeps the old queue playing until the new one is ready, so that's paused now.
    autoplayPending = false;
    Narrate.pause().catch(() => undefined);
}

export function toggle(): void {
    if (playingOrAboutTo()) pause();
    else play();
}

/** Whether playback is under way or about to be. */
function playingOrAboutTo(): boolean {
    return state.status === "playing" || (state.status === "preparing" && autoplayPending);
}

/** Plays from (or, while paused, moves to) the start of a sentence. */
export function jumpTo(ref: SentenceRef): void {
    const doc = state.document;
    if (doc === null) return;
    set({ at: ref, word: null, into: 0 });
    saveNow();
    if (state.status === "preparing") {
        // Replaces the load in flight, which would otherwise start from where it began.
        load(ref, autoplayPending).catch(() => undefined);
        return;
    }
    if (!loaded()) return;
    const queued = queuedHolding(ref.sentenceId);
    const target = queued?.part.utterances.some(
        (utterance) =>
            utterance.id === ref.sentenceId &&
            !isSkipped(utterance.sentence, activeSettings().skip),
    );
    if (queued !== null && target) {
        Narrate.seek({ key: queued.key, utteranceId: ref.sentenceId })
            .then(() => fill(generation))
            .catch(() => load(ref, state.status === "playing"));
        return;
    }
    load(ref, state.status === "playing").catch(() => undefined);
}

function order(): SentenceRef[] {
    const doc = state.document;
    if (doc === null) return [];
    return playbackTimeline(doc, state.selection, activeSettings().skip).entries;
}

/** How long the current sentence has been playing, in the listener's time. */
function heardMs(): number {
    if (state.at === null) return 0;
    const status = Narrate.getStatus();
    if (status.utteranceId !== state.at.sentenceId || status.positionMs === undefined) return 0;
    const timing = queue?.items
        .find((queued) => queued.key === status.key)
        ?.timings.get(status.utteranceId);
    if (timing === undefined) return 0;
    return (status.positionMs - timing.startMs) / Math.max(status.rate, 0.5);
}

/** Previous or next sentence, as the dock's buttons and the headphones do. */
export function stepSentence(delta: 1 | -1): void {
    const restart = delta < 0 && loaded() && heardMs() > RESTART_AFTER_MS;
    const target = restart
        ? state.at
        : delta > 0
          ? nextSentence(order(), state.at)
          : previousSentence(order(), state.at);
    if (target === null) return;
    if (loaded() && queuedHolding(target.sentenceId) !== null) {
        // Moved here at once so a second press steps on from the target, not from where the
        // module's event hasn't arrived yet. The module restarts a sentence by the same rule.
        set({ at: target, word: null, into: 0 });
        Narrate.step("sentence", delta).catch(() => jumpTo(target));
        return;
    }
    jumpTo(target);
}

export function stepSection(delta: 1 | -1): void {
    const target = delta > 0 ? nextSection(order(), state.at) : previousSection(order(), state.at);
    if (target !== null) jumpTo(target);
}

/**
 * Turns sections on and off. Playback carries on from the current sentence, or, when its section
 * was switched off, from the start of the next section that's on.
 */
export function setSelection(selection: SectionSelection): void {
    const doc = state.document;
    if (doc === null) return;
    const wasPlaying = playingOrAboutTo();
    const at = resolved(doc, selection, activeSettings().skip, state.at);
    const moved = at?.sentenceId !== state.at?.sentenceId;
    set({ selection, at, ...(moved ? { word: null, into: 0 } : {}) });
    saveNow();
    // A load in flight was built from the old selection, so it's replaced too.
    if (state.status === "preparing" || (queue !== null && state.status !== "idle")) {
        load(at, wasPlaying).catch(() => undefined);
    }
}

/** Changes a sample session's voice, speed or skipping, as a settings change would. */
export function setSampleSettings(patch: Partial<SampleSettings>): void {
    if (sample === null) return;
    sample = { ...sample, ...patch };
    applySettings();
}

/** Whether a sample session is open. */
export function playingSample(): boolean {
    return sample !== null;
}

/** Stops and forgets the current paper, for signing out and when a sample session ends. */
export function closePlayback(): void {
    sample = null;
    generation += 1;
    queue = null;
    waiting = false;
    listeningSince = null;
    Narrate.stop().catch(() => undefined);
    state = IDLE;
    set({});
}
