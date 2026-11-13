import { describe, expect, it } from "vitest";
import { sampleDocument } from "./sample-document.ts";
import {
    defaultSelection,
    isSectionOn,
    selectedSections,
    selectionWithout,
    toggleSection,
} from "./sections.ts";

const doc = sampleDocument();

describe("sections", () => {
    it("starts with every section on", () => {
        expect(defaultSelection(doc)).toEqual({ S1: true, S2: true, S3: true });
        expect(isSectionOn({}, "S2")).toBe(true);
    });

    it("toggles a section and never leaves none on", () => {
        let selection = toggleSection(doc, defaultSelection(doc), "S1");
        selection = toggleSection(doc, selection, "S2");
        expect(selectedSections(doc, selection).map((s) => s.id)).toEqual(["S3"]);
        const same = toggleSection(doc, selection, "S3");
        expect(same).toBe(selection);
        expect(toggleSection(doc, selection, "S1").S1).toBe(true);
    });

    it("reads the whole document when a stored selection has nothing on", () => {
        expect(selectedSections(doc, { S1: false, S2: false, S3: false })).toHaveLength(3);
    });

    it("switches off sections by title", () => {
        expect(selectionWithout(doc, ["method", "Unknown"])).toEqual({
            S1: true,
            S2: true,
            S3: false,
        });
    });
});
