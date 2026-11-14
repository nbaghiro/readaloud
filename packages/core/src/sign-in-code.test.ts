import { describe, expect, it } from "vitest";
import {
    checkCode,
    cleanCode,
    isEmail,
    normalizeEmail,
    resendWait,
    secondsUntil,
} from "./sign-in-code.ts";

describe("sign-in codes", () => {
    it("recognises emails", () => {
        expect(isEmail(" Amara@Example.org ")).toBe(true);
        expect(isEmail("amara@example")).toBe(false);
        expect(isEmail("amara example.org")).toBe(false);
        expect(normalizeEmail(" Amara@Example.org ")).toBe("amara@example.org");
    });

    it("cleans what was typed", () => {
        expect(cleanCode("12 34-56 7")).toBe("123456");
    });

    it("checks a code", () => {
        const stored = { code: "000000", expiresAt: 1000, attempts: 0 };
        expect(checkCode(stored, "000 000", 10)).toBe("ok");
        expect(checkCode(stored, "123456", 10)).toBe("wrong");
        expect(checkCode(stored, "000000", 1000)).toBe("expired");
        expect(checkCode({ ...stored, attempts: 5 }, "000000", 10)).toBe("too_many");
        expect(checkCode(null, "000000", 10)).toBe("missing");
    });

    it("waits 30 seconds between codes", () => {
        expect(resendWait(null, 0)).toBe(0);
        expect(resendWait(0, 1)).toBe(30);
        expect(resendWait(0, 29_001)).toBe(1);
        expect(resendWait(0, 30_000)).toBe(0);
    });
});

describe("secondsUntil", () => {
    it("counts whole seconds down to a time and stops at zero", () => {
        expect(secondsUntil(null, 0)).toBe(0);
        expect(secondsUntil(45_000, 0)).toBe(45);
        expect(secondsUntil(45_000, 44_500)).toBe(1);
        expect(secondsUntil(45_000, 50_000)).toBe(0);
    });
});
