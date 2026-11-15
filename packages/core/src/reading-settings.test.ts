import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, withDefaults } from "./reading-settings.ts";

describe("reading settings", () => {
    it("fills in what's missing", () => {
        expect(withDefaults(null)).toEqual(DEFAULT_SETTINGS);
        const settings = withDefaults({ speed: 1.6, skip: { citations: false } as never });
        expect(settings.speed).toBe(1.6);
        expect(settings.skip.citations).toBe(false);
        expect(settings.skip.footnotes).toBe(true);
        expect(settings.onboarded).toBe(false);
    });

    it("drops the old topics and starts fields empty", () => {
        const settings = withDefaults({ topics: ["papers"], skip: { citations: false } } as never);
        expect(settings).not.toHaveProperty("topics");
        expect(settings.fields).toEqual([]);
        expect(settings.skip.citations).toBe(false);
    });
});
