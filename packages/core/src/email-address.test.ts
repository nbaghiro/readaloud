import { describe, expect, it } from "vitest";
import { forwardingLocalPart } from "./email-address.ts";

describe("forwardingLocalPart", () => {
    it("uses the first name and a stable suffix", () => {
        const part = forwardingLocalPart("01J9ACCOUNT", "Amara Okafor");
        expect(part).toMatch(/^amara\.[a-z2-9]{4}$/);
        expect(forwardingLocalPart("01J9ACCOUNT", "Amara Okafor")).toBe(part);
        expect(forwardingLocalPart("01J9OTHER", "Amara Okafor")).not.toBe(part);
    });

    it("makes names safe for an address", () => {
        expect(forwardingLocalPart("x", "Zoë-Anne Brontë")).toMatch(/^zoeanne\./);
        expect(forwardingLocalPart("x", null)).toMatch(/^reader\./);
        expect(forwardingLocalPart("x", "李")).toMatch(/^reader\./);
    });

    it("leaves out look-alike characters", () => {
        for (let i = 0; i < 200; i += 1) {
            expect(forwardingLocalPart(`seed${i}`, "a").split(".")[1]).not.toMatch(/[01oli]/);
        }
    });
});
