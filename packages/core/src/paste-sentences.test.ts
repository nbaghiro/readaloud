import { describe, expect, it } from "vitest";
import { documentFromText } from "./paste.ts";

function splitSentences(text: string): string[] {
    const block = documentFromText(text, { id: "t", title: "T" }).sections[0]?.blocks[0];
    if (block?.type !== "paragraph") return [];
    return block.sentences.map((s) => (s.spans[0]?.kind === "text" ? s.spans[0].text : ""));
}

describe("pasted sentences", () => {
    it("splits plain prose", () => {
        expect(splitSentences("One here. Two there! Three?")).toEqual([
            "One here.",
            "Two there!",
            "Three?",
        ]);
    });

    it("keeps abbreviations, initials and decimals inside a sentence", () => {
        expect(splitSentences("As Vaswani et al. show in Fig. 2, it works. Next one.")).toEqual([
            "As Vaswani et al. show in Fig. 2, it works.",
            "Next one.",
        ]);
        expect(splitSentences("We use e.g. Adam and i.e. SGD. Then J. Smith agreed.")).toEqual([
            "We use e.g. Adam and i.e. SGD.",
            "Then J. Smith agreed.",
        ]);
        expect(splitSentences("The loss fell to 3.5 at step 2. See Eq. 4 and Sec. 3.")).toEqual([
            "The loss fell to 3.5 at step 2.",
            "See Eq. 4 and Sec. 3.",
        ]);
    });

    it("keeps a list number with its item and handles quotes", () => {
        expect(splitSentences("1. First we route. Then we attend.")).toEqual([
            "1. First we route.",
            "Then we attend.",
        ]);
        expect(splitSentences('He said "stop." Then left.')).toEqual([
            'He said "stop."',
            "Then left.",
        ]);
    });

    it("needs a capital to end a sentence and handles empty text", () => {
        expect(splitSentences("ends with a.b lower case. still one")).toEqual([
            "ends with a.b lower case. still one",
        ]);
        expect(splitSentences("   ")).toEqual([]);
    });
});
