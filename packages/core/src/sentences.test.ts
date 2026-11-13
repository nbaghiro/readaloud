import { describe, expect, it } from "vitest";
import { sentenceRanges, splitSentences } from "./sentences.ts";

describe("splitSentences", () => {
    it("splits on full stops, question marks and exclamation marks", () => {
        expect(splitSentences("We let the model choose. Does it help? Yes!  It does.")).toEqual([
            "We let the model choose.",
            "Does it help?",
            "Yes!",
            "It does.",
        ]);
    });

    it("keeps abbreviations common in papers inside the sentence", () => {
        expect(
            splitSentences(
                "As Vaswani et al. Showed in Fig. 2 and Eq. 3, routing helps, e.g. On long inputs. " +
                    "See Sec. 4 and Tab. 1, i.e. The appendix.",
            ),
        ).toEqual([
            "As Vaswani et al. Showed in Fig. 2 and Eq. 3, routing helps, e.g. On long inputs.",
            "See Sec. 4 and Tab. 1, i.e. The appendix.",
        ]);
    });

    it("keeps initials and decimals", () => {
        expect(
            splitSentences("R.S. Hamilton and J. Smith got 0.92 recall. Then 3.5 points more."),
        ).toEqual(["R.S. Hamilton and J. Smith got 0.92 recall.", "Then 3.5 points more."]);
    });

    it("ends a sentence after a lettered label", () => {
        expect(splitSentences("Details are in Appendix D. The rest follows.")).toEqual([
            "Details are in Appendix D.",
            "The rest follows.",
        ]);
    });

    it("doesn't split a leading list number", () => {
        expect(splitSentences("1. Introduction comes first. 2 more follow.")).toEqual([
            "1. Introduction comes first.",
            "2 more follow.",
        ]);
    });

    it("keeps closing quotes and brackets with the sentence they end", () => {
        expect(splitSentences('He said "stop." (Then it stopped.) Next one.')).toEqual([
            'He said "stop."',
            "(Then it stopped.)",
            "Next one.",
        ]);
    });

    it("doesn't split before a lower-case word", () => {
        expect(splitSentences("The cost is O(n). x is small.")).toEqual([
            "The cost is O(n). x is small.",
        ]);
    });

    it("handles text with no ending mark and empty text", () => {
        expect(splitSentences("No full stop at the end")).toEqual(["No full stop at the end"]);
        expect(splitSentences("   ")).toEqual([]);
    });
});

describe("sentenceRanges", () => {
    it("returns trimmed ranges into the original text", () => {
        const text = "  First one. Second one.  ";
        expect(sentenceRanges(text)).toEqual([
            { start: 2, end: 12 },
            { start: 13, end: 24 },
        ]);
    });
});
