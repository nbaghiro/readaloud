import { describe, expect, it } from "vitest";
import { findSentenceId, noteQuote } from "./note-quote.ts";
import { sampleDocument } from "./sample-document.ts";
import { normalizeForSearch, shownText } from "./sentence-text.ts";

const doc = sampleDocument();

describe("notes", () => {
    it("quotes a sentence with the one before it", () => {
        expect(noteQuote(doc, "S2.B1.2")).toEqual({
            sentenceIds: ["S2.B1.1", "S2.B1.2"],
            quote: "Attention costs grow with length. Each query sees k blocks.",
        });
    });

    it("writes maths in a quote as text, not TeX", () => {
        const copy = JSON.parse(JSON.stringify(doc)) as typeof doc;
        const block = copy.sections[1]?.blocks[0];
        const sentence = block?.type === "paragraph" ? block.sentences[1] : undefined;
        const math = sentence?.spans[1];
        if (math?.kind === "math") math.tex = "2^{10}";
        expect(noteQuote(copy, "S2.B1.2")?.quote).toBe(
            "Attention costs grow with length. Each query sees 2¹⁰ blocks.",
        );
    });

    it("quotes a sentence alone after a heading or for an unknown id", () => {
        expect(noteQuote(doc, "S1.B1.1")?.sentenceIds).toEqual(["S1.B1.1"]);
        expect(noteQuote(doc, "nope")).toBeNull();
    });

    it("finds a sentence by a phrase in it", () => {
        expect(findSentenceId(doc, "DENSE attention")).toBe("S1.B1.2");
        expect(findSentenceId(doc, "not there")).toBeNull();
        expect(findSentenceId(doc, " ")).toBeNull();
    });

    it("gives shown text with citations as shown and footnote marks dropped", () => {
        const sentence = doc.sections[0]?.blocks[0];
        expect(
            sentence?.type === "paragraph" && shownText(sentence.sentences[1] ?? { spans: [] }),
        ).toBe("This is faster than dense attention [1].");
        expect(normalizeForSearch("  A  b ")).toBe("a b");
    });
});
