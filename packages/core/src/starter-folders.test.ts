import { describe, expect, it } from "vitest";
import { STARTER_FOLDERS, starterOffer } from "./starter-folders.ts";

describe("starterOffer", () => {
    it("offers every starter as rows when there are no folders", () => {
        expect(starterOffer([])).toEqual({ kind: "rows", names: [...STARTER_FOLDERS] });
    });

    it("shrinks to the starters left after the first folder", () => {
        expect(starterOffer(["Thesis"])).toEqual({
            kind: "also",
            names: ["Reading group", "To read on the train", "Work"],
        });
    });

    it("keeps the also line at two folders, including names of the person's own", () => {
        expect(starterOffer(["Reading group", "Systems"])).toEqual({
            kind: "also",
            names: ["Thesis", "To read on the train", "Work"],
        });
    });

    it("offers nothing from three folders on", () => {
        expect(starterOffer(["Reading group", "Thesis", "Work"])).toEqual({ kind: "none" });
        expect(starterOffer(["A", "B", "C", "D"])).toEqual({ kind: "none" });
    });

    it("skips a starter whose name exists, ignoring case and spaces", () => {
        expect(starterOffer(["  work ", "THESIS"])).toEqual({
            kind: "also",
            names: ["Reading group", "To read on the train"],
        });
    });
});
