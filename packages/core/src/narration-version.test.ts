import { describe, expect, it } from "vitest";
import { settingsVersion } from "./narration-version.ts";

describe("settingsVersion", () => {
    const base = { speechVersion: 1, citations: true, engineVoiceId: "com.apple.voice.Daniel" };

    it("is stable for the same settings", () => {
        expect(settingsVersion(base)).toBe(settingsVersion({ ...base }));
        expect(settingsVersion(base)).toMatch(/^[0-9a-z]{7,}$/);
    });

    it("changes with the citations switch, the voice and the speech version", () => {
        const first = settingsVersion(base);
        expect(settingsVersion({ ...base, citations: false })).not.toBe(first);
        expect(settingsVersion({ ...base, engineVoiceId: "other" })).not.toBe(first);
        expect(settingsVersion({ ...base, speechVersion: 2 })).not.toBe(first);
    });
});
