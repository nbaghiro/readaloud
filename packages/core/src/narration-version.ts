/**
 * A short, stable hash of everything that changes a section's audio apart from speed: the speech
 * functions' version, whether inline citations are read, the engine voice and the exact text of
 * each utterance. Part of the narration cache key, so a change renders again instead of playing
 * stale audio, including when a paper's saved body is replaced by a newer parse.
 */
export function settingsVersion(options: {
    speechVersion: number;
    citations: boolean;
    engineVoiceId: string;
    /** The part's utterances, as sent to be rendered. */
    utterances?: readonly { id: string; text: string }[];
}): string {
    const content = (options.utterances ?? []).map((u) => `${u.id}\u0001${u.text}`).join("\u0002");
    const input = `${options.speechVersion}|${options.citations ? "skip" : "read"}|${options.engineVoiceId}|${content}`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(36).padStart(7, "0");
}
