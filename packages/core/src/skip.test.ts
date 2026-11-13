import { describe, expect, it } from "vitest";
import { DEFAULT_SKIPS, isSkipped, skipsForTopics } from "./skip.ts";

describe("isSkipped", () => {
    it("skips each role by its own switch", () => {
        expect(isSkipped({ role: "caption" }, DEFAULT_SKIPS)).toBe(true);
        expect(isSkipped({ role: "footnote" }, DEFAULT_SKIPS)).toBe(true);
        expect(isSkipped({ role: "reference" }, DEFAULT_SKIPS)).toBe(true);
        expect(isSkipped({ role: "pageHeader" }, DEFAULT_SKIPS)).toBe(true);
        expect(isSkipped({ role: "caption" }, { ...DEFAULT_SKIPS, captions: false })).toBe(false);
        expect(isSkipped({ role: "footnote" }, { ...DEFAULT_SKIPS, captions: false })).toBe(true);
    });

    it("never skips body or heading sentences", () => {
        expect(isSkipped({ role: "body" }, DEFAULT_SKIPS)).toBe(false);
        expect(isSkipped({ role: "heading" }, DEFAULT_SKIPS)).toBe(false);
    });
});

describe("skipsForTopics", () => {
    it("skips everything for papers, textbooks or no choice", () => {
        expect(skipsForTopics([])).toEqual(DEFAULT_SKIPS);
        expect(skipsForTopics(["papers", "books"])).toEqual(DEFAULT_SKIPS);
        expect(skipsForTopics(["text"])).toEqual(DEFAULT_SKIPS);
    });

    it("reads citations in articles and footnotes in books", () => {
        expect(skipsForTopics(["articles"]).citations).toBe(false);
        expect(skipsForTopics(["work"]).citations).toBe(true);
        expect(skipsForTopics(["books"]).footnotes).toBe(false);
        expect(skipsForTopics(["news"]).captions).toBe(true);
    });

    it("returns a copy, not the shared default", () => {
        const skips = skipsForTopics([]);
        skips.citations = false;
        expect(DEFAULT_SKIPS.citations).toBe(true);
    });
});
