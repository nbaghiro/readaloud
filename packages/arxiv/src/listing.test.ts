import { describe, expect, it } from "vitest";
import type { ArxivEntry } from "./atom-feed.ts";
import {
    DEFAULT_CATEGORIES,
    categoryQuery,
    forYouCategories,
    listeningMinutes,
    newestIn,
    queryUrl,
    searchArxiv,
    shortReads,
} from "./listing.ts";
import type { Fetcher } from "./request.ts";
import { savedPage } from "./saved-page.ts";

const API = savedPage("1706.03762/api.xml");

const entry = (pageCount: number | null): ArxivEntry => ({
    arxivId: "1",
    version: null,
    title: "t",
    abstract: "",
    authors: [],
    published: null,
    updated: null,
    categories: [],
    comment: null,
    doi: null,
    pageCount,
});

describe("listing", () => {
    it("builds API queries", () => {
        expect(categoryQuery(["cs.LG", "cs.CL"])).toBe("cat:cs.LG OR cat:cs.CL");
        expect(categoryQuery(["math", "physics", "hep-th"])).toBe(
            "cat:math.* OR cat:physics.* OR cat:hep-th",
        );
        expect(queryUrl({ search: "cat:cs.CL", max: 10, newest: true })).toBe(
            "https://export.arxiv.org/api/query?search_query=cat%3Acs.CL&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending",
        );
    });

    it("estimates listening time from the page count", () => {
        expect(listeningMinutes(4)).toBe(15);
        expect(listeningMinutes(0)).toBe(1);
    });

    it("keeps papers of six pages or fewer for short reads", () => {
        expect(
            shortReads([entry(4), entry(6), entry(7), entry(null)]).map((e) => e.pageCount),
        ).toEqual([4, 6]);
    });

    it("picks For you categories from the library, or the defaults", () => {
        expect(forYouCategories([])).toEqual(DEFAULT_CATEGORIES);
        expect(
            forYouCategories([["cs.CL"], ["cs.LG", "cs.CL"], ["cs.LG"], ["math.DG"]], [], 2),
        ).toEqual(["cs.LG", "cs.CL"]);
    });

    it("follows the chosen fields until the library has three arXiv papers", () => {
        const fields = ["cs.DC", "cs.OS"];
        expect(forYouCategories([], fields)).toEqual(fields);
        expect(forYouCategories([["cs.CL"], ["cs.LG"]], fields)).toEqual(fields);
        expect(forYouCategories([["cs.CL"], ["cs.LG"], ["cs.CL"]], fields)).toEqual([
            "cs.CL",
            "cs.LG",
        ]);
    });

    it("fetches and parses lists", async () => {
        const calls: string[] = [];
        const fetch: Fetcher = async (url) => {
            calls.push(url);
            return { status: 200, text: async () => API };
        };
        const newest = await newestIn(["cs.CL"], 5, { fetch });
        expect(newest[0]?.title).toBe("Attention Is All You Need");
        const found = await searchArxiv("attention  need!", 5, { fetch });
        expect(found.length).toBe(1);
        expect(calls[1]).toContain("search_query=all%3Aattention%20AND%20all%3Aneed");
        expect(await searchArxiv("   ", 5, { fetch })).toEqual([]);
        expect(calls.length).toBe(2);
    });

    it("rejects with network when arXiv doesn't answer", async () => {
        const fetch: Fetcher = async () => ({ status: 404, text: async () => "" });
        await expect(newestIn(["cs.CL"], 5, { fetch })).rejects.toMatchObject({ code: "network" });
    });
});
