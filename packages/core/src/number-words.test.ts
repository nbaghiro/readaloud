import { describe, expect, it } from "vitest";
import { countOf, numberWord } from "./number-words.ts";

describe("numberWord", () => {
    it("writes words up to ten and figures after", () => {
        expect(numberWord(0)).toBe("none");
        expect(numberWord(4)).toBe("four");
        expect(numberWord(10)).toBe("ten");
        expect(numberWord(31)).toBe("31");
    });
});

describe("countOf", () => {
    it("uses the singular for one", () => {
        expect(countOf(1, "paper")).toBe("one paper");
        expect(countOf(6, "paper")).toBe("six papers");
        expect(countOf(2, "collection")).toBe("two collections");
        expect(countOf(31, "paper")).toBe("31 papers");
        expect(countOf(0, "collection")).toBe("no collections");
    });
});
