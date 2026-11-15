import { describe, expect, it } from "vitest";
import {
    categoryAffinity,
    rankSuggestions,
    withoutVersion,
    type Candidate,
    type LibrarySignal,
    type SuggestionSignals,
} from "./suggestion-ranking.ts";

function candidate(arxivId: string, categories: string[], kind: Candidate["kind"] = "paper") {
    return {
        arxivId,
        title: `Paper ${arxivId}`,
        byline: "Someone",
        year: 2020,
        categories,
        pageCount: null,
        kind,
    } satisfies Candidate;
}

function paper(
    arxivId: string,
    categories: string[],
    state: "added" | "listened" | "finished" = "added",
): LibrarySignal {
    return {
        arxivId,
        categories,
        listened: state !== "added",
        finished: state === "finished",
    };
}

const NONE: SuggestionSignals = { topics: [], library: [], dismissed: [], added: [] };

const CATALOGUE = [
    candidate("1001.00001", ["cs.CL"]),
    candidate("1001.00002", ["cs.CL"]),
    candidate("1001.00003", ["cs.LG", "stat.ML"]),
    candidate("1001.00004", ["math.OC"], "overview"),
    candidate("1001.00005", ["cs.CL"], "report"),
    candidate("1001.00006", ["quant-ph"]),
];

const ids = (list: { id: string }[]) => list.map((s) => s.id);

describe("suggestion ranking", () => {
    it("weighs finished papers over listened ones over papers only added", () => {
        const affinity = categoryAffinity([
            paper("a", ["cs.CL", "cs.LG"], "finished"),
            paper("b", ["cs.LG"], "listened"),
            paper("c", ["math.OC"]),
        ]);
        expect(affinity.get("cs.CL")).toBe(3);
        expect(affinity.get("cs.LG")).toBe(3.5);
        expect(affinity.get("math.OC")).toBe(1);
    });

    it("keeps the catalogue's order for an empty library, spread across categories", () => {
        expect(ids(rankSuggestions(CATALOGUE, NONE, 4))).toEqual([
            "1001.00001",
            "1001.00003",
            "1001.00004",
            "1001.00006",
        ]);
    });

    it("follows the library's categories and says why", () => {
        const signals = { ...NONE, library: [paper("9", ["math.OC"], "finished")] };
        const [first] = rankSuggestions(CATALOGUE, signals, 1);
        expect(first?.id).toBe("1001.00004");
        expect(first?.reason).toBe("math.OC, like papers you've finished");
    });

    it("counts a secondary category at half", () => {
        const signals = { ...NONE, library: [paper("9", ["stat.ML"], "listened")] };
        const [first] = rankSuggestions(CATALOGUE, signals, 1);
        expect(first?.id).toBe("1001.00003");
        expect(first?.reason).toBe("stat.ML, like papers you're listening to");
    });

    it("uses the onboarding topics that say something about papers", () => {
        expect(ids(rankSuggestions(CATALOGUE, { ...NONE, topics: ["text"] }, 1))).toEqual([
            "1001.00004",
        ]);
        expect(ids(rankSuggestions(CATALOGUE, { ...NONE, topics: ["work"] }, 1))).toEqual([
            "1001.00005",
        ]);
        expect(rankSuggestions(CATALOGUE, { ...NONE, topics: ["work"] }, 1)[0]?.reason).toBe(
            "A technical report",
        );
        expect(ids(rankSuggestions(CATALOGUE, { ...NONE, topics: ["books"] }, 1))).toEqual([
            "1001.00001",
        ]);
    });

    it("never suggests a paper in the library, dismissed or already added", () => {
        const signals: SuggestionSignals = {
            topics: [],
            library: [paper("1001.00001v3", ["cs.CL"])],
            dismissed: ["1001.00002"],
            added: ["1001.00005"],
        };
        const list = ids(rankSuggestions(CATALOGUE, signals, 10));
        expect(list).not.toContain("1001.00001");
        expect(list).not.toContain("1001.00002");
        expect(list).not.toContain("1001.00005");
        expect(list).toHaveLength(3);
    });

    it("lets a strong category lead while other fields keep a place", () => {
        const signals = {
            ...NONE,
            library: [paper("a", ["cs.CL"], "finished"), paper("b", ["cs.CL"], "finished")],
        };
        const list = rankSuggestions(CATALOGUE, signals, 4);
        expect(ids(list)).toEqual(["1001.00001", "1001.00002", "1001.00005", "1001.00003"]);
        expect(list[3]?.reason).toBe("A well-known paper in cs.LG");
    });

    it("drops arXiv versions", () => {
        expect(withoutVersion("2106.09685v2")).toBe("2106.09685");
        expect(withoutVersion("math/0211159")).toBe("math/0211159");
    });
});
