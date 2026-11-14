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

    it("changes when the text of an utterance changes", () => {
        const utterances = [{ id: "S1.B1.1", text: "Attention is all you need." }];
        const first = settingsVersion({ ...base, utterances });
        expect(settingsVersion({ ...base, utterances: [...utterances] })).toBe(first);
        expect(
            settingsVersion({ ...base, utterances: [{ id: "S1.B1.1", text: "Attention helps." }] }),
        ).not.toBe(first);
        expect(
            settingsVersion({
                ...base,
                utterances: [{ id: "S1.B1.2", text: "Attention is all you need." }],
            }),
        ).not.toBe(first);
    });
});
