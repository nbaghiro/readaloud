import { describe, expect, it } from "vitest";
import { sampleDocument } from "./sample-document.ts";
import { documentStats, findingsSentence } from "./stats.ts";

describe("stats", () => {
    it("counts what a document holds", () => {
        expect(documentStats(sampleDocument())).toEqual({
            sections: 2,
            equations: 1,
            algorithms: 1,
            figures: 1,
            tables: 1,
            citations: 1,
            hasReferences: true,
        });
    });

    it("writes the design's sentence", () => {
        const findings = {
            sections: 6,
            equations: 1,
            algorithms: 1,
            figures: 1,
            tables: 0,
            citations: 14,
            hasReferences: true,
        };
        expect(findingsSentence(findings)).toBe(
            "Found 6 sections, 1 equation, 1 algorithm, 1 figure and a reference list.",
        );
        const plain = {
            ...findings,
            equations: 0,
            algorithms: 0,
            figures: 0,
            hasReferences: false,
        };
        expect(findingsSentence({ ...plain, sections: 1 })).toBe("Found 1 section.");
        expect(findingsSentence({ ...plain, tables: 2 })).toBe("Found 6 sections and 2 tables.");
    });
});
