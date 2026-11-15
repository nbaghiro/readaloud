import { describe, expect, it } from "vitest";
import { FIELDS } from "./fields.ts";
import { FIRST_PAPERS, firstPapers, SAMPLE_ARXIV_ID } from "./first-papers.ts";

describe("first papers", () => {
    it("starts with the sample's paper and has no repeats", () => {
        expect(FIRST_PAPERS[0]?.arxivId).toBe(SAMPLE_ARXIV_ID);
        expect(new Set(FIRST_PAPERS.map((p) => p.arxivId)).size).toBe(FIRST_PAPERS.length);
    });

    it("tags every paper with known fields and offers at least two for each field", () => {
        const ids = FIELDS.map((field) => field.id);
        for (const paper of FIRST_PAPERS) {
            expect(paper.fields.length).toBeGreaterThan(0);
            for (const field of paper.fields) expect(ids).toContain(field);
        }
        for (const field of ids) {
            expect(firstPapers([field]).length).toBeGreaterThanOrEqual(3);
        }
    });

    it("offers the sample, then papers from the chosen fields in editorial order", () => {
        expect(firstPapers(["machine-learning", "systems"]).map((p) => p.arxivId)).toEqual([
            "1706.03762",
            "2205.14135",
            "2309.06180",
            "1412.6980",
        ]);
        expect(firstPapers(["quantum"]).map((p) => p.arxivId)).toEqual([
            "1706.03762",
            "quant-ph/9508027",
            "quant-ph/9605043",
            "1801.00862",
        ]);
    });

    it("offers the start of the list with no fields chosen", () => {
        expect(firstPapers([], 3)).toEqual(FIRST_PAPERS.slice(0, 3));
    });
});
