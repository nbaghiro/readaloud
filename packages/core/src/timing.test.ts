import { describe, expect, it } from "vitest";
import { durationMs, finishTime, formatClock, minutes, WORDS_PER_MINUTE } from "./timing.ts";

describe("timing", () => {
    it("turns words into time at a speed", () => {
        expect(durationMs(WORDS_PER_MINUTE, 1)).toBe(60_000);
        expect(durationMs(330, 2)).toBe(60_000);
        expect(durationMs(0, 1)).toBe(0);
        expect(minutes(5115, 1)).toBe(31);
        expect(minutes(10, 1)).toBe(1);
        expect(minutes(0, 1)).toBe(0);
    });

    it("formats a clock", () => {
        expect(formatClock(42_000)).toBe("0:42");
        expect(formatClock(725_000)).toBe("12:05");
        expect(formatClock(3_729_000)).toBe("1:02:09");
        expect(formatClock(-5)).toBe("0:00");
    });

    it("gives a finish time", () => {
        expect(finishTime(1000, 500)).toBe(1500);
        expect(finishTime(1000, -1)).toBe(1000);
    });
});
