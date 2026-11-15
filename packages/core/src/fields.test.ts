import { describe, expect, it } from "vitest";
import { FIELDS, fieldCategories, fieldsPhrase, knownFields } from "./fields.ts";

describe("fields", () => {
    it("has ten fields with unique ids", () => {
        expect(FIELDS).toHaveLength(10);
        expect(new Set(FIELDS.map((field) => field.id)).size).toBe(FIELDS.length);
    });

    it("lists the chosen fields in their own order and drops unknown ids", () => {
        expect(knownFields(["systems", "gone", "machine-learning"]).map((f) => f.id)).toEqual([
            "machine-learning",
            "systems",
        ]);
    });

    it("gives the categories of the chosen fields without repeats", () => {
        expect(fieldCategories(["systems", "machine-learning"])).toEqual([
            "cs.LG",
            "stat.ML",
            "cs.DC",
            "cs.OS",
        ]);
        expect(fieldCategories([])).toEqual([]);
    });

    it("names the fields in a phrase", () => {
        expect(fieldsPhrase([])).toBe("");
        expect(fieldsPhrase(["quantum"])).toBe("quantum");
        expect(fieldsPhrase(["systems", "machine-learning"])).toBe("machine learning and systems");
        expect(fieldsPhrase(["theory", "language", "vision"])).toBe(
            "language, computer vision and theory",
        );
    });
});
