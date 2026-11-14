import { describe, expect, it } from "vitest";
import type { Sentence } from "./document.ts";
import { DEFAULT_SKIPS } from "./skip.ts";
import { spokenSentence, wordAt } from "./speech.ts";

const sentence: Sentence = {
    id: "S1.B1.1",
    role: "body",
    spans: [
        { kind: "text", text: "Dense attention costs " },
        { kind: "math", tex: "n^2", spoken: "n squared" },
        { kind: "text", text: " in the length " },
        { kind: "citation", text: "[3]", referenceIds: ["R3"], spoken: "reference 3" },
        { kind: "text", text: "." },
        { kind: "footnoteMark", mark: "1", footnoteId: "F1" },
    ],
};

describe("spokenSentence", () => {
    it("drops skipped citations and tidies the punctuation after them", () => {
        const spoken = spokenSentence(sentence, DEFAULT_SKIPS);
        expect(spoken.text).toBe("Dense attention costs n squared in the length.");
    });

    it("reads citations when they aren't skipped", () => {
        const spoken = spokenSentence(sentence, { citations: false });
        expect(spoken.text).toBe("Dense attention costs n squared in the length reference 3.");
    });

    it("maps every spoken word back to its span and shown word", () => {
        const { words } = spokenSentence(sentence, DEFAULT_SKIPS);
        expect(words.map((word) => word.source)).toEqual([
            { span: 0, word: 0 },
            { span: 0, word: 1 },
            { span: 0, word: 2 },
            { span: 1, word: 0 },
            { span: 1, word: 0 },
            { span: 2, word: 0 },
            { span: 2, word: 1 },
            { span: 2, word: 2 },
        ]);
    });

    it("uses the sentence's own spoken text with no map", () => {
        const heading: Sentence = {
            id: "S2.H",
            role: "heading",
            spans: [{ kind: "text", text: "Method" }],
            spoken: "Section 2, Method.",
        };
        const spoken = spokenSentence(heading, DEFAULT_SKIPS);
        expect(spoken.text).toBe("Section 2, Method.");
        expect(spoken.words.every((word) => word.source === null)).toBe(true);
    });

    it("reads maths from TeX when it has no spoken form", () => {
        const spoken = spokenSentence({ spans: [{ kind: "math", tex: "x_i" }] }, DEFAULT_SKIPS);
        expect(spoken.text).toBe("x sub i");
    });
});

describe("wordAt", () => {
    it("finds the word a voice's range starts in", () => {
        const { text, words } = spokenSentence(sentence, DEFAULT_SKIPS);
        const offset = text.indexOf("length");
        expect(wordAt(words, offset)?.source).toEqual({ span: 2, word: 2 });
        expect(wordAt(words, 0)?.source).toEqual({ span: 0, word: 0 });
    });
});
