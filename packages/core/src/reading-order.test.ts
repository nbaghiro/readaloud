import { describe, expect, it } from "vitest";
import { DEFAULT_SKIPS } from "./skip.ts";
import { sampleDocument } from "./sample-document.ts";
import {
    firstSentenceOf,
    indexIn,
    nextSection,
    nextSentence,
    previousSection,
    previousSentence,
    readingOrder,
    REFERENCES_SECTION_ID,
    resolveAfter,
    sectionSentences,
    sectionStart,
    sentenceIndex,
} from "./reading-order.ts";

const doc = sampleDocument();
const all = { S1: true, S2: true, S3: true };
const ids = (order: { sentenceId: string }[]) => order.map((entry) => entry.sentenceId);
const ref = (sectionId: string, blockId: string, sentenceId: string) => ({
    sectionId,
    blockId,
    sentenceId,
});

describe("readingOrder", () => {
    it("reads headings, body, equations and announcements with the default skips", () => {
        expect(ids(readingOrder(doc, all, DEFAULT_SKIPS))).toEqual([
            "S1.H",
            "S1.B1.1",
            "S1.B1.2",
            "S2.H",
            "S2.B1.1",
            "S2.B1.2",
            "S2.B2.1",
            "S2.B3.1",
            "S3.H",
            "S3.B1.1",
            "S3.B2.1",
            "S3.B3.1",
            "S3.B3.2",
        ]);
    });

    it("reads footnotes after their block, captions in place and references at the end", () => {
        const skips = { ...DEFAULT_SKIPS, footnotes: false, captions: false, references: false };
        const order = ids(readingOrder(doc, { ...all, S3: false }, skips));
        expect(order).toEqual([
            "S1.H",
            "S1.B1.1",
            "S1.B1.2",
            "S2.H",
            "S2.B1.1",
            "S2.B1.2",
            "F1.1",
            "S2.B2.1",
            "S2.B3.1",
            "S2.B4.C1",
            "R1.1",
            "R2.1",
        ]);
        const footnote = readingOrder(doc, all, skips).find((e) => e.sentenceId === "F1.1");
        expect(footnote?.blockId).toBe("S2.B1");
        expect(readingOrder(doc, all, skips).at(-1)?.sectionId).toBe(REFERENCES_SECTION_ID);
    });

    it("drops switched-off sections", () => {
        const order = readingOrder(doc, { S1: false, S2: true, S3: false }, DEFAULT_SKIPS);
        expect(new Set(order.map((entry) => entry.sectionId))).toEqual(new Set(["S2"]));
    });

    it("gives one section with its captions and footnotes for rendering", () => {
        const skips = { ...DEFAULT_SKIPS, captions: false, footnotes: false };
        expect(ids(sectionSentences(doc, "S2", skips))).toContain("S2.B4.C1");
        expect(ids(sectionSentences(doc, "S2", skips))).toContain("F1.1");
        expect(ids(sectionSentences(doc, REFERENCES_SECTION_ID, DEFAULT_SKIPS))).toEqual([
            "R1.1",
            "R2.1",
        ]);
        expect(sectionSentences(doc, "S9", DEFAULT_SKIPS)).toEqual([]);
    });
});

describe("moving through the order", () => {
    const order = readingOrder(doc, all, DEFAULT_SKIPS);

    it("steps by sentence and stops at the ends", () => {
        expect(nextSentence(order, ref("S1", "S1.B1", "S1.B1.2"))?.sentenceId).toBe("S2.H");
        expect(nextSentence(order, ref("S3", "S3.B3", "S3.B3.2"))).toBeNull();
        expect(previousSentence(order, ref("S2", "S2.H", "S2.H"))?.sentenceId).toBe("S1.B1.2");
        expect(previousSentence(order, ref("S1", "S1.H", "S1.H"))?.sentenceId).toBe("S1.H");
        expect(nextSentence(order, null)?.sentenceId).toBe("S1.H");
    });

    it("lands on the next read sentence when the current one is now skipped", () => {
        const caption = ref("S2", "S2.B4", "S2.B4.C1");
        expect(indexIn(order, caption)).toBe(3);
        expect(nextSentence(order, caption)?.sentenceId).toBe("S2.H");
        const goneSection = readingOrder(doc, { S1: true, S2: false, S3: true }, DEFAULT_SKIPS);
        expect(indexIn(goneSection, ref("S2", "S2.B1", "S2.B1.1"))).toBe(0);
    });

    it("carries on into the next read section when the current one is switched off", () => {
        const noMethod = readingOrder(doc, { S1: true, S2: false, S3: true }, DEFAULT_SKIPS);
        const inMethod = ref("S2", "S2.B1", "S2.B1.2");
        expect(noMethod[resolveAfter(doc, noMethod, inMethod)]?.sentenceId).toBe("S3.H");
        const caption = ref("S2", "S2.B4", "S2.B4.C1");
        expect(order[resolveAfter(doc, order, caption)]?.sentenceId).toBe("S3.H");
        expect(resolveAfter(doc, order, ref("S2", "S2.B1", "S2.B1.2"))).toBe(5);
    });

    it("starts over when nothing is read after the sentence, and on an empty order", () => {
        const introOnly = readingOrder(doc, { S1: true, S2: false, S3: false }, DEFAULT_SKIPS);
        expect(resolveAfter(doc, introOnly, ref("S3", "S3.B1", "S3.B1.1"))).toBe(0);
        expect(resolveAfter(doc, [], null)).toBe(-1);
        expect(resolveAfter(doc, order, null)).toBe(0);
    });

    it("steps by section", () => {
        const inIntro = ref("S2", "S2.B1", "S2.B1.2");
        expect(nextSection(order, inIntro)?.sentenceId).toBe("S3.H");
        expect(nextSection(order, ref("S3", "S3.B1", "S3.B1.1"))).toBeNull();
        expect(previousSection(order, inIntro)?.sentenceId).toBe("S1.H");
        expect(previousSection(order, ref("S1", "S1.B1", "S1.B1.2"))?.sentenceId).toBe("S1.H");
        expect(sectionStart(order, inIntro)?.sentenceId).toBe("S2.H");
    });

    it("returns nothing for an empty order", () => {
        expect(nextSentence([], null)).toBeNull();
        expect(previousSection([], null)).toBeNull();
    });
});

describe("lookups", () => {
    it("finds where a section starts", () => {
        expect(firstSentenceOf(doc, "S3")).toEqual(ref("S3", "S3.H", "S3.H"));
        expect(firstSentenceOf(doc, REFERENCES_SECTION_ID)?.sentenceId).toBe("R1.1");
        expect(firstSentenceOf(doc, "nope")).toBeNull();
    });

    it("indexes every sentence, footnotes and references included", () => {
        const index = sentenceIndex(doc);
        expect(index.get("F1.1")?.blockId).toBe("S2.B1");
        expect(index.get("R2.1")?.sectionId).toBe(REFERENCES_SECTION_ID);
        expect(index.get("S3.B2.C1")?.sentence.role).toBe("caption");
    });
});
