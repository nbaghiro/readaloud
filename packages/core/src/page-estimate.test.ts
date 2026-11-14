import { describe, expect, it } from "vitest";
import { estimatePage, pagePosition } from "./page-estimate.ts";

describe("estimatePage", () => {
    it("maps a share of the reading onto the page count", () => {
        expect(estimatePage(0, 14)).toBe(1);
        expect(estimatePage(0.25, 14)).toBe(4);
        expect(estimatePage(0.999, 14)).toBe(14);
        expect(estimatePage(1, 14)).toBe(14);
    });

    it("treats a missing page count as one page", () => {
        expect(estimatePage(0.5, null)).toBe(1);
        expect(estimatePage(Number.NaN, 10)).toBe(1);
    });

    it("places the line within its page", () => {
        expect(pagePosition(0.5, 4)).toBe(0);
        expect(pagePosition(0.125, 4)).toBeCloseTo(0.5);
    });
});
