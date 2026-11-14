import type { Document, Sentence, SentenceRef } from "@readaloud/core/document";
import type {
    LibraryItem,
    ReadingSettings,
    SectionSelection,
    SkipSettings,
} from "@readaloud/core/library-sync";
import type { NarrationAudio, UtteranceTiming } from "@readaloud/core/narration";
import { settingsVersion } from "@readaloud/core/narration-version";
import { progressFraction, timeline, type Timeline } from "@readaloud/core/progress";
import {
    indexIn,
    nextSection,
    nextSentence,
    previousSection,
    previousSentence,
    readingOrder,
    REFERENCES_SECTION_ID,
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
import { Asset } from "expo-asset";
import * as Haptics from "expo-haptics";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { Narrate, type QueueItem } from "../modules/narrate/narrate.ts";
import { narrateErrorMessage } from "../modules/narrate/narrate-error.ts";
import { backend } from "./backend.ts";
import { demoFixtures } from "./demo-fixtures.ts";
import { progressFor, saveProgress, subscribeLibrary } from "./library.ts";
import { touchNarration } from "./narration-device.ts";
import { readSettings } from "./settings.ts";
import { engineVoice, plainPath } from "./voices-device.ts";

/**
 * What's being read: the document, the sentence and word the voice is on, and whether it's
 * playing. Screens read it with `usePlayback`; the narrate module does the playing. Each selected
 * section is rendered (in parts of up to 60 sentences) the first time it's needed, loaded at the
 * current sentence, and the next parts are rendered and appended while it plays.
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
const LOOKAHEAD = 2;
const SAVE_EVERY_MS = 2000;

let state: PlaybackState = IDLE;
const listeners = new Set<() => void>();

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

/** The voice's speaking rate at 1x, measured from what it has rendered, 165 until then. */
export function wordsPerMinute(voiceId: string): number {
    const sample = measured.get(voiceId);
    if (sample === undefined || sample.ms < 20_000) return WORDS_PER_MINUTE;
    return Math.round((sample.words / sample.ms) * 60_000);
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

type Queued = {
    part: Part;
    key: string;
    audio: NarrationAudio;
    timings: Map<string, UtteranceTiming>;
};

type Queue = {
    signature: string;
    voiceId: string;
    version: string;
    parts: Part[];
    items: Queued[];
    spoken: Map<string, SpokenSentence>;
};

let queue: Queue | null = null;
/** Bumped by every load, so work for an earlier load stops when it finds it's out of date. */
let generation = 0;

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

function skipList(part: Part, skips: SkipSettings): string[] {
    return part.utterances
        .filter((utterance) => isSkipped(utterance.sentence, skips))
        .map((utterance) => utterance.id);
}

function signatureOf(
    documentId: string,
    voiceId: string,
    version: string,
    selection: SectionSelection,
    skips: SkipSettings,
): string {
    return JSON.stringify([documentId, voiceId, version, selection, skips.references]);
}

async function renderPart(doc: Document, part: Part, voiceId: string, version: string) {
    const audio = await backend.narration.render({
        documentId: doc.id,
        sectionId: part.partId,
        voiceId,
        settingsVersion: version,
        utterances: part.utterances.map(({ id, text, pauseAfterMs }) => ({
            id,
            text,
            pauseAfterMs,
        })),
    });
    const words = part.utterances.reduce(
        (sum, utterance) => sum + utterance.text.split(" ").length,
        0,
    );
    measure(voiceId, words, audio.durationMs);
    return audio;
}

function queueItem(queued: Queued, skips: SkipSettings): QueueItem {
    const audioFile = queued.audio.audioFile;
    return {
        key: queued.key,
        sectionId: queued.part.sectionId,
        audioFile,
        timingsFile: `${audioFile.replace(/\/[^/]+$/, "")}/timings.json`,
        skip: skipList(queued.part, skips),
        title: queued.part.title,
    };
}

function toQueued(part: Part, audio: NarrationAudio): Queued {
    return {
        part,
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
    const index = indexIn(order, at);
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

async function artwork(uri: string | null): Promise<string | null> {
    if (uri === null) return null;
    try {
        if (uri.startsWith("fixture:")) {
            const module = demoFixtures?.image(uri) ?? null;
            if (module === null) return null;
            const asset = Asset.fromModule(module);
            await asset.downloadAsync();
            return asset.localUri === null ? null : plainPath(asset.localUri);
        }
        return uri.startsWith("file:") ? plainPath(uri) : null;
    } catch {
        return null;
    }
}

function failed(error: unknown): string {
    if (isServiceError(error)) return error.message;
    return narrateErrorMessage(error);
}

/** Renders the part holding `at`, loads it into the player and keeps the next parts coming. */
async function load(at: SentenceRef | null, autoplay: boolean): Promise<void> {
    const doc = state.document;
    if (doc === null) return;
    const mine = ++generation;
    const settings = readSettings();
    const skips = settings.skip;
    set({ status: "preparing", error: null });
    try {
        const engine = await engineVoice(settings.voiceId);
        const version = settingsVersion({
            speechVersion: SPEECH_VERSION,
            citations: skips.citations,
            engineVoiceId: engine.identifier,
        });
        const parts = buildParts(doc, state.selection, skips);
        const start = startPoint(parts, doc, state.selection, skips, at);
        if (start === null) {
            set({ status: "idle", error: "There's nothing in this paper to read aloud." });
            return;
        }
        const first = parts[start.partIndex] as Part;
        const audio = await renderPart(doc, first, settings.voiceId, version);
        if (mine !== generation) return;
        const spoken = new Map<string, SpokenSentence>();
        for (const part of parts) {
            for (const utterance of part.utterances) {
                spoken.set(utterance.id, spokenSentence(utterance.sentence, skips));
            }
        }
        const queued = toQueued(first, audio);
        queue = {
            signature: signatureOf(doc.id, settings.voiceId, version, state.selection, skips),
            voiceId: settings.voiceId,
            version,
            parts,
            items: [queued],
            spoken,
        };
        const item = state.item;
        await Narrate.load({
            queue: [queueItem(queued, skips)],
            start: { key: queued.key, utteranceId: start.utteranceId },
            rate: settings.speed,
            nowPlaying: {
                title: item?.title ?? doc.title,
                artist: item?.byline ?? doc.byline,
                artworkFile: null,
            },
            autoplay,
        });
        if (mine !== generation) {
            // Paused or replaced while the module was loading: don't let this load play on.
            if (autoplay && state.status !== "playing") Narrate.pause().catch(() => undefined);
            return;
        }
        touchNarration(queued.key);
        const sentence = indexOf(doc).get(start.utteranceId);
        set({
            status: autoplay ? "playing" : "paused",
            ...(sentence !== undefined ? { at: toRef(sentence), word: null, into: 0 } : {}),
        });
        artwork(item?.coverUri ?? null)
            .then((file) => {
                if (mine !== generation || file === null) return;
                return Narrate.setNowPlaying({
                    title: item?.title ?? doc.title,
                    artist: item?.byline ?? doc.byline,
                    artworkFile: file,
                });
            })
            .catch(() => undefined);
        fill(mine).catch(() => undefined);
    } catch (error) {
        if (mine !== generation) return;
        set({ status: "idle", error: failed(error) });
    }
}

/** Renders and appends parts until `LOOKAHEAD` are queued after the one playing. */
async function fill(mine: number): Promise<void> {
    const doc = state.document;
    while (queue !== null && doc !== null && mine === generation) {
        const current = queue.items.findIndex((queued) =>
            queued.part.utterances.some((utterance) => utterance.id === state.at?.sentenceId),
        );
        const ahead = queue.items.length - 1 - Math.max(0, current);
        if (ahead >= LOOKAHEAD) return;
        const lastPart = queue.items[queue.items.length - 1]?.part;
        const nextIndex = lastPart === undefined ? -1 : queue.parts.indexOf(lastPart) + 1;
        const part = queue.parts[nextIndex];
        if (part === undefined) return;
        const audio = await renderPart(doc, part, queue.voiceId, queue.version);
        if (mine !== generation || queue === null) return;
        const queued = toQueued(part, audio);
        queue.items.push(queued);
        await Narrate.append([queueItem(queued, readSettings().skip)]);
    }
}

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

// ---- Progress ---------------------------------------------------------------------------------

let lastSave = 0;
let listeningSince: number | null = null;

function saveNow(extra: { finished?: boolean } = {}): void {
    const doc = state.document;
    if (doc === null || state.documentId === null) return;
    const now = Date.now();
    const listenedMs = listeningSince === null ? 0 : now - listeningSince;
    listeningSince = state.status === "playing" ? now : null;
    lastSave = now;
    const line = playbackTimeline(doc, state.selection, readSettings().skip);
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
let applied: ReadingSettings | null = null;

function start(): void {
    if (started) return;
    started = true;
    Narrate.addListener("utterance", (event) => {
        const doc = state.document;
        if (doc === null) return;
        const entry = indexOf(doc).get(event.utteranceId);
        if (entry === undefined) return;
        set({ at: toRef(entry), word: null, into: 0 });
        saveSoon();
        fill(generation).catch(() => undefined);
    });
    Narrate.addListener("word", (event) => {
        if (state.at?.sentenceId !== event.utteranceId) return;
        const timing = queuedHolding(event.utteranceId)?.timings.get(event.utteranceId);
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
        touchNarration(event.key);
        fill(generation).catch(() => undefined);
    });
    Narrate.addListener("state", (event) => {
        if (state.status === "preparing") return;
        if (event.state === "playing") {
            listeningSince ??= Date.now();
            set({ status: "playing", error: null });
        } else if (event.state === "paused") {
            set({ status: "paused" });
            saveNow();
        } else if (event.state === "ended") {
            set({ status: "ended", word: null });
            saveNow({ finished: true });
        } else if (event.state === "idle") {
            set({ status: "idle", word: null });
        }
    });
    Narrate.addListener("error", (event) => set({ error: event.message }));
    AppState.addEventListener("change", (next) => {
        if (next !== "active") saveNow();
    });
    applied = readSettings();
    subscribeLibrary(() => {
        let next: ReadingSettings;
        try {
            next = readSettings();
        } catch {
            return;
        }
        const before = applied;
        applied = next;
        if (before === null || !loaded()) return;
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
                Narrate.setSkips(queued.key, skipList(queued.part, next.skip)).catch(
                    () => undefined,
                );
            }
        }
    });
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

/**
 * Makes `doc` the paper being read, at its saved place, unless another paper is playing and
 * `force` isn't set. Returns whether it's now the current paper.
 */
export function openDocument(
    doc: Document,
    item: PlaybackState["item"],
    options: { force?: boolean; at?: SentenceRef } = {},
): boolean {
    start();
    if (state.documentId === doc.id && state.document === doc) {
        if (options.at !== undefined) jumpTo(options.at);
        return true;
    }
    if (state.documentId !== null && state.status === "playing" && !options.force) return false;
    if (state.documentId !== null && state.documentId !== doc.id) saveNow();
    generation += 1;
    queue = null;
    Narrate.stop().catch(() => undefined);
    const progress = progressFor(doc.id);
    const selection = progress?.sections ?? {};
    const skips = readSettings().skip;
    const index = indexOf(doc);
    const saved = progress?.at ?? null;
    const at =
        options.at ??
        (saved !== null && index.has(saved.sentenceId) ? saved : firstRef(doc, selection, skips));
    state = { ...IDLE, documentId: doc.id, document: doc, item, selection, at };
    set({});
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
    if (state.status === "paused" && queue !== null) {
        Narrate.play().catch((error: unknown) => set({ error: failed(error) }));
        return;
    }
    if (state.status === "ended") {
        const doc = state.document;
        const at = doc === null ? null : firstRef(doc, state.selection, readSettings().skip);
        set({ at });
        load(at, true).catch(() => undefined);
        return;
    }
    load(state.at, true).catch(() => undefined);
}

export function pause(): void {
    if (state.status === "preparing") {
        // A reload (a new voice, say) keeps the old queue playing until the new one is ready.
        generation += 1;
        set({ status: "idle" });
    }
    Narrate.pause().catch(() => undefined);
}

export function toggle(): void {
    if (state.status === "playing" || state.status === "preparing") pause();
    else play();
}

/** Plays from (or, while paused, moves to) the start of a sentence. */
export function jumpTo(ref: SentenceRef): void {
    const doc = state.document;
    if (doc === null) return;
    set({ at: ref, word: null, into: 0 });
    saveNow();
    if (!loaded()) return;
    const queued = queuedHolding(ref.sentenceId);
    const target = queued?.part.utterances.some(
        (utterance) =>
            utterance.id === ref.sentenceId && !isSkipped(utterance.sentence, readSettings().skip),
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
    return playbackTimeline(doc, state.selection, readSettings().skip).entries;
}

/** Previous or next sentence, as the dock's buttons and the headphones do. */
export function stepSentence(delta: 1 | -1): void {
    const target =
        delta > 0 ? nextSentence(order(), state.at) : previousSentence(order(), state.at);
    if (target === null) return;
    if (loaded() && queuedHolding(target.sentenceId) !== null) {
        // Moved here at once so a second press steps on from the target, not from where the
        // module's event hasn't arrived yet.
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

/** Turns sections on and off; playback carries on from the current sentence. */
export function setSelection(selection: SectionSelection): void {
    if (state.document === null) return;
    const wasPlaying = state.status === "playing";
    set({ selection });
    saveNow();
    if (queue !== null && state.status !== "idle")
        load(state.at, wasPlaying).catch(() => undefined);
}

/** Stops and forgets the current paper, for signing out. */
export function closePlayback(): void {
    generation += 1;
    queue = null;
    Narrate.stop().catch(() => undefined);
    state = IDLE;
    set({});
}
