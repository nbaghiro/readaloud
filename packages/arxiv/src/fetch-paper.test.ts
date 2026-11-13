import { ServiceError } from "@readaloud/core/service-error";
import { describe, expect, it } from "vitest";
import {
    type FetchStage,
    MIN_WORDS,
    NO_HTML_MESSAGE,
    fetchPaper,
    htmlUrls,
} from "./fetch-paper.ts";
import type { Fetcher } from "./request.ts";
import { savedPage } from "./saved-page.ts";

const API = savedPage("1706.03762/api.xml");
const AR5IV = savedPage("1706.03762/ar5iv.html");
const PDF_ONLY = savedPage("1412.6980/page-v9.html");

/** A fake arXiv: each URL prefix answers with a status and body, or throws. */
function fakeArxiv(routes: Record<string, { status: number; body: string } | Error>): {
    fetch: Fetcher;
    calls: string[];
} {
    const calls: string[] = [];
    const fetch: Fetcher = async (url) => {
        calls.push(url);
        const key = Object.keys(routes).find((prefix) => url.startsWith(prefix));
        const route = key === undefined ? { status: 404, body: "" } : routes[key];
        if (route instanceof Error) throw route;
        const answer = route ?? { status: 404, body: "" };
        return { status: answer.status, text: async () => answer.body };
    };
    return { fetch, calls };
}

describe("fetchPaper", () => {
    it("falls back to ar5iv when arxiv.org's page has no text", async () => {
        const stages: FetchStage[] = [];
        const { fetch, calls } = fakeArxiv({
            "https://export.arxiv.org/api/query": { status: 200, body: API },
            "https://oaipmh.arxiv.org/": {
                status: 200,
                body: "<license>http://arxiv.org/licenses/nonexclusive-distrib/1.0/</license>",
            },
            "https://arxiv.org/html/": { status: 200, body: PDF_ONLY },
            "https://ar5iv.labs.arxiv.org/html/": { status: 200, body: AR5IV },
        });
        const paper = await fetchPaper("https://arxiv.org/abs/1706.03762", {
            id: "doc-1",
            fetch,
            onStage: (stage) => stages.push(stage),
        });
        expect(paper.htmlUrl).toBe("https://ar5iv.labs.arxiv.org/html/1706.03762");
        expect(paper.license).toBe("arxiv-nonexclusive-1.0");
        expect(paper.document.id).toBe("doc-1");
        expect(paper.document.title).toBe("Attention Is All You Need");
        expect(paper.document.byline).toBe("Vaswani, Shazeer, Parmar et al.");
        expect(paper.document.pageCount).toBe(15);
        expect(paper.document.source).toMatchObject({
            kind: "arxiv",
            arxivId: "1706.03762",
            version: "v7",
        });
        expect(paper.words).toBeGreaterThan(MIN_WORDS);
        expect(calls.filter((c) => c.includes("/html/")).length).toBe(2);
        expect(stages).toEqual(["metadata", "download", "parse", "download", "parse"]);
    });

    it("stops at arxiv.org when its page has the text", async () => {
        const { fetch, calls } = fakeArxiv({
            "https://export.arxiv.org/api/query": { status: 200, body: API },
            "https://arxiv.org/html/": { status: 200, body: AR5IV },
        });
        const paper = await fetchPaper("1706.03762", { id: "doc-1", fetch });
        expect(paper.htmlUrl).toBe("https://arxiv.org/html/1706.03762");
        expect(paper.license).toBe("none");
        expect(calls.some((c) => c.includes("ar5iv"))).toBe(false);
    });

    it("asks for a pinned version", () => {
        expect(htmlUrls({ id: "1412.6980", version: "v8" })).toEqual([
            "https://arxiv.org/html/1412.6980v8",
            "https://ar5iv.labs.arxiv.org/html/1412.6980v8",
        ]);
    });

    it("says so when neither page has readable text", async () => {
        const { fetch } = fakeArxiv({
            "https://export.arxiv.org/api/query": { status: 200, body: API },
            "https://arxiv.org/html/": { status: 404, body: "" },
            "https://ar5iv.labs.arxiv.org/html/": { status: 200, body: PDF_ONLY },
        });
        await expect(fetchPaper("1706.03762", { id: "d", fetch })).rejects.toEqual(
            new ServiceError("not_found", NO_HTML_MESSAGE),
        );
    });

    it("reports a paper arXiv doesn't have", async () => {
        const { fetch } = fakeArxiv({
            "https://export.arxiv.org/api/query": {
                status: 200,
                body: `<feed xmlns="http://www.w3.org/2005/Atom"></feed>`,
            },
        });
        await expect(fetchPaper("2401.99999", { id: "d", fetch })).rejects.toMatchObject({
            code: "not_found",
            message: "arXiv has no paper with that id.",
        });
    });

    it("reports no connection plainly", async () => {
        const { fetch } = fakeArxiv({ "https://": new TypeError("Network request failed") });
        await expect(fetchPaper("1706.03762", { id: "d", fetch })).rejects.toMatchObject({
            code: "network",
            message: "The paper couldn't be downloaded. Check your connection and try again.",
        });
    });

    it("reports arXiv being busy", async () => {
        const { fetch } = fakeArxiv({ "https://": { status: 503, body: "" } });
        await expect(fetchPaper("1706.03762", { id: "d", fetch })).rejects.toMatchObject({
            code: "rate_limited",
            retryAfter: 60,
        });
    });

    it("rejects input that isn't an arXiv id", async () => {
        const { fetch, calls } = fakeArxiv({});
        await expect(fetchPaper("not a paper", { id: "d", fetch })).rejects.toMatchObject({
            code: "invalid",
        });
        expect(calls).toEqual([]);
    });

    it("passes a cancelled download on as cancelled", async () => {
        const abort = new Error("aborted");
        abort.name = "AbortError";
        const { fetch } = fakeArxiv({ "https://": abort });
        await expect(fetchPaper("1706.03762", { id: "d", fetch })).rejects.toMatchObject({
            code: "cancelled",
        });
    });
});
