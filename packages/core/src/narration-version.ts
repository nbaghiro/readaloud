/**
 * A short, stable hash of everything that changes a section's audio apart from speed: the speech
 * functions' version, whether inline citations are read, and the engine voice. Part of the
 * narration cache key, so a change renders again instead of playing stale audio.
 */
export function settingsVersion(options: {
    speechVersion: number;
    citations: boolean;
    engineVoiceId: string;
}): string {
    const input = `${options.speechVersion}|${options.citations ? "skip" : "read"}|${options.engineVoiceId}`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(36).padStart(7, "0");
}
