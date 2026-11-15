import { describe, expect, it } from "vitest";
import { bodyRevision, itemFor } from "./library-item.ts";
import { documentFromText } from "./paste.ts";
import { sampleDocument } from "./sample-document.ts";

const SAMPLE_DOCUMENT = sampleDocument();

describe("itemFor", () => {
    it("takes the title, source and words from the document and leaves the person's fields empty", () => {
        const item = itemFor(SAMPLE_DOCUMENT, "doc-1", 1000);
        expect(item.id).toBe("doc-1");
        expect(item.title).toBe(SAMPLE_DOCUMENT.title);
        expect(item.addedAt).toBe(1000);
        expect(item.folderId).toBe(null);
        expect(item.favourite).toBe(false);
        expect(item.spokenWords).toBeGreaterThan(0);
    });

    it("gives pasted text no arXiv id or categories", () => {
        const doc = documentFromText("One sentence here. Another one there.", { id: "p" });
        const item = itemFor(doc, "p", 0);
        expect(item.sourceKind).toBe("paste");
        expect(item.arxivId).toBe(null);
        expect(item.categories).toEqual([]);
    });
});

describe("bodyRevision", () => {
    it("changes with the model version", () => {
        const next = { ...SAMPLE_DOCUMENT, modelVersion: SAMPLE_DOCUMENT.modelVersion + 1 };
        expect(bodyRevision(next)).not.toBe(bodyRevision(SAMPLE_DOCUMENT));
    });
});
