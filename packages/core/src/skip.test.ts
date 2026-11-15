import { describe, expect, it } from "vitest";
import { DEFAULT_SKIPS, isSkipped } from "./skip.ts";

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
