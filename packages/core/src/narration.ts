/**
 * Audio for one section with timings for every sentence and word. On device today (the narrate
 * module with the system voices); a cloud voice returns the same shape later, so the player
 * doesn't change when it arrives.
 */

export type NarrationUtterance = {
    /** The sentence id. */
    id: string;
    /** Exactly what's spoken, from the speech functions in core. */
    text: string;
    /** Silence after it: 250 ms after a sentence, 500 after a paragraph, 800 after a heading. */
    pauseAfterMs?: number;
};

export type NarrationRequest = {
    documentId: string;
    sectionId: string;
    voiceId: string;
    /**
     * Changes whenever the audio could change: the voice, the speech functions' version, the
     * settings that alter a sentence's words (inline citations) and the utterances' text. Speed
     * is not part of it.
     */
    settingsVersion: string;
    utterances: NarrationUtterance[];
};

export type WordTiming = {
    startMs: number;
    endMs: number;
    /** Character range in the utterance's `text`. */
    start: number;
    length: number;
};

export type UtteranceTiming = {
    id: string;
    startMs: number;
    endMs: number;
    words: WordTiming[];
};

export type NarrationAudio = {
    /** `documentId/sectionId/voiceId/settingsVersion`. */
    key: string;
    /** Absolute path of the audio file. */
    audioFile: string;
    durationMs: number;
    utterances: UtteranceTiming[];
};

export type NarrationCacheStats = {
    sections: number;
    bytes: number;
};

export function narrationKey(request: {
    documentId: string;
    sectionId: string;
    voiceId: string;
    settingsVersion: string;
}): string {
    return [request.documentId, request.sectionId, request.voiceId, request.settingsVersion].join(
        "/",
    );
}

export interface NarrationService {
    /** Cached audio for the request's key, or null. Never renders. */
    cached(request: NarrationRequest): Promise<NarrationAudio | null>;
    /** Renders (or returns the cached copy). `onProgress` gets 0 to 1. */
    render(
        request: NarrationRequest,
        onProgress?: (fraction: number) => void,
    ): Promise<NarrationAudio>;
    cancel(key: string): Promise<void>;
    /** Marks audio as just played, so the cache keeps it longest. */
    played(key: string): Promise<void>;
    stats(): Promise<NarrationCacheStats>;
    clear(): Promise<void>;
}
