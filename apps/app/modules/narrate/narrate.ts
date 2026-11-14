import { NativeModule, requireNativeModule } from "expo";
import type { UtteranceTiming } from "@readaloud/core/narration";

/**
 * On-device narration: renders a section with AVSpeechSynthesizer into a cached audio file with
 * sentence and word timings, and plays a queue of rendered sections. iOS only. The contract is in
 * `.docs/plan-v1.md` under "The narrate module". Errors carry a code and a readable message;
 * see `narrate-error.ts`.
 */

export type SystemVoice = {
    identifier: string;
    name: string;
    /** BCP 47: "en-GB". */
    language: string;
    quality: "default" | "enhanced" | "premium";
    gender: "male" | "female" | "unspecified";
};

export type RenderUtterance = {
    /** The sentence id. */
    id: string;
    /** Exactly what's spoken. */
    text: string;
    /** Silence written after this utterance, in milliseconds. */
    pauseAfterMs: number;
};

export type RenderOptions = {
    /** `documentId/sectionId/voiceId/settingsVersion`, from `narrationKey` in core. */
    key: string;
    /** Absolute path of the folder to write `audio.m4a` and `timings.json` into. Created. */
    directory: string;
    /** A `SystemVoice.identifier`. */
    voice: string;
    utterances: RenderUtterance[];
};

export type RenderedSection = {
    key: string;
    /** Absolute path of `audio.m4a`. */
    audioFile: string;
    /** Absolute path of `timings.json`, which holds `utterances`. */
    timingsFile: string;
    durationMs: number;
    utterances: UtteranceTiming[];
};

export type QueueItem = {
    key: string;
    sectionId: string;
    audioFile: string;
    /** The sentence and word timings that came with the audio. */
    utterances: UtteranceTiming[];
    /** Utterance ids to play past: captions, footnotes and references while they're skipped. */
    skip: string[];
    /** The section's title, for Now Playing ("2 Method"). */
    title: string;
    /**
     * The estimated time at 1x in the section before this item, and the section's estimated
     * length, so Now Playing shows the whole section while only some of it is queued.
     */
    sectionOffsetMs: number;
    sectionMs: number;
};

export type NowPlaying = {
    /** The document's title. */
    title: string;
    /** The byline. */
    artist: string;
    /** Absolute path of the cover image, or null. */
    artworkFile: string | null;
};

export type LoadOptions = {
    queue: QueueItem[];
    start: { key: string; utteranceId: string | null };
    /** 0.5 to 4. Clamped. */
    rate: number;
    nowPlaying: NowPlaying;
    autoplay: boolean;
};

export type PlayerState = "idle" | "loading" | "playing" | "paused" | "ended";

export type StateReason = "user" | "remote" | "interruption" | "routeChange" | "queueEnd" | "error";

export type PlayerStatus = {
    state: PlayerState;
    rate: number;
    key?: string;
    utteranceId?: string;
    positionMs?: number;
    durationMs?: number;
};

export type RemoteCommand =
    "play" | "pause" | "toggle" | "nextSentence" | "previousSentence" | "seek" | "rate";

export type NarrateEvents = {
    renderProgress: (event: { key: string; fraction: number }) => void;
    state: (event: { state: PlayerState; reason: StateReason }) => void;
    /** A new sentence started. */
    utterance: (event: { key: string; sectionId: string; utteranceId: string }) => void;
    /** A new word started; `wordIndex` indexes the utterance's `words`. */
    word: (event: { key: string; utteranceId: string; wordIndex: number }) => void;
    /** About four times a second while playing, in the current item's timeline. */
    progress: (event: { key: string; positionMs: number; durationMs: number }) => void;
    itemChange: (event: { key: string; sectionId: string }) => void;
    /**
     * A lock screen, Control Center or headphone command the module has already carried out.
     * `atEnd` is set on a play the module didn't carry out because the queue had played to its
     * end: the app starts over, or plays the next part once it's appended.
     */
    remote: (event: { command: RemoteCommand; value?: number; atEnd?: boolean }) => void;
    interruption: (event: { phase: "began" | "ended"; willResume: boolean }) => void;
    route: (event: {
        reason: "newDevice" | "oldDeviceUnavailable" | "other";
        output: string;
    }) => void;
    error: (event: { message: string; key?: string }) => void;
};

declare class NarrateNative extends NativeModule<NarrateEvents> {
    /** English system voices installed on this phone. */
    listVoices(): Promise<SystemVoice[]>;

    renderSection(options: RenderOptions): Promise<RenderedSection>;
    /** Stops a render in progress; its promise rejects and partial files are removed. */
    cancelRender(key: string): Promise<void>;

    /** Replaces the queue and sets up the audio session, Now Playing and remote commands. */
    load(options: LoadOptions): Promise<void>;
    /** Adds rendered sections to the end of the queue, while it plays. */
    append(items: QueueItem[]): Promise<void>;
    /** Changes which utterances of a queued item are played past, effective immediately. */
    setSkips(key: string, skip: string[]): Promise<void>;

    play(): Promise<void>;
    pause(): Promise<void>;
    /** Empties the queue, ends the audio session and clears Now Playing. */
    stop(): Promise<void>;
    /** Jumps to the start of an utterance in a queued item. */
    seek(target: { key: string; utteranceId: string }): Promise<void>;
    /**
     * Moves by sentences or sections. A step back by sentence more than 1.5 seconds into the
     * current one restarts it, as the design's previous-sentence button does.
     */
    step(unit: "sentence" | "section", delta: number): Promise<void>;
    /** 0.5 to 4, keeping pitch. Takes effect without a gap. */
    setRate(rate: number): Promise<void>;
    setNowPlaying(meta: NowPlaying): Promise<void>;
    getStatus(): PlayerStatus;

    /** Plays a short file (a voice sample) over a paused queue. */
    playSample(audioFile: string): Promise<void>;
    stopSample(): Promise<void>;
}

export const Narrate = requireNativeModule<NarrateNative>("Narrate");
