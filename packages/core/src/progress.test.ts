import { describe, expect, it } from "vitest";
import { DEFAULT_SKIPS } from "./skip.ts";
import { sampleDocument } from "./sample-document.ts";
import {
    documentWords,
    progressFraction,
    sectionWords,
    sentenceAtFraction,
    sentenceNumber,
    timeLeft,
    timeline,
    wordsBefore,
} from "./progress.ts";

const doc = sampleDocument();
const all = { S1: true, S2: true, S3: true };
const line = timeline(doc, all, DEFAULT_SKIPS);
const ref = (sectionId: string, blockId: string, sentenceId: string) => ({
    sectionId,
    blockId,
    sentenceId,
});

describe("timeline", () => {
    it("counts the words read, leaving out skipped citations", () => {
        expect(line.entries[0]?.words).toBe(1);
        const withCitations = timeline(doc, all, { ...DEFAULT_SKIPS, citations: false });
        expect(withCitations.totalWords).toBe(line.totalWords + 4);
    });

    it("measures progress and finds the sentence at a fraction", () => {
        expect(wordsBefore(line, null)).toBe(0);
        expect(progressFraction(line, ref("S1", "S1.H", "S1.H"))).toBe(0);
        const method = ref("S3", "S3.H", "S3.H");
        const fraction = progressFraction(line, method);
        expect(fraction).toBeGreaterThan(0.5);
        expect(sentenceAtFraction(line, fraction)?.sentenceId).toBe("S3.H");
        expect(sentenceAtFraction(line, 0)?.sentenceId).toBe("S1.H");
        expect(sentenceAtFraction(line, 1)?.sentenceId).toBe("S3.B3.2");
    });

    it("numbers sentences within their section", () => {
        expect(sentenceNumber(line, ref("S2", "S2.B1", "S2.B1.2"))).toEqual({ index: 3, count: 5 });
        expect(sentenceNumber(timeline(doc, {}, DEFAULT_SKIPS), null)).toEqual({
            index: 1,
            count: 3,
        });
    });

    it("estimates time left in the document and the section", () => {
        const at = ref("S3", "S3.H", "S3.H");
        const words = sectionWords(line, "S3");
        const left = timeLeft(line, at, 1, 60);
        expect(left.sectionMs).toBe(words * 1000);
        expect(left.totalMs).toBe(words * 1000);
        expect(timeLeft(line, at, 2, 60).totalMs).toBe(words * 500);
        expect(timeLeft(line, at, 1, 60, 1).totalMs).toBe((words - 3) * 1000);
        const fromStart = timeLeft(line, null, 1, 60);
        expect(fromStart.totalMs).toBe(line.totalWords * 1000);
        expect(fromStart.sectionMs).toBe(sectionWords(line, "S1") * 1000);
    });

    it("totals a document", () => {
        expect(documentWords(doc, all, DEFAULT_SKIPS)).toBe(line.totalWords);
        expect(timeLeft(timeline(doc, all, DEFAULT_SKIPS), null, 1).totalMs).toBeGreaterThan(0);
    });
});
