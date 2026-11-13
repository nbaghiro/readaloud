import { describe, expect, it } from "vitest";
import {
    connectorMessage,
    EMPTY_PASTE,
    INVALID_LINK,
    inputFromLink,
    NEEDS_SERVER,
    routeIngest,
    type ArxivParser,
} from "./ingest-route.ts";

// A stand-in for packages/arxiv's parser: core can't import it.
const parseArxiv: ArxivParser = (ref) => {
    const match = /(?:arxiv\.org\/abs\/|10\.48550\/arXiv\.|^)(\d{4}\.\d{4,5})(v\d+)?$/i.exec(
        ref.trim(),
    );
    return match?.[1] === undefined ? null : { id: match[1], version: match[2] ?? null };
};

describe("inputFromLink", () => {
    it("classifies what was pasted", () => {
        expect(inputFromLink("1706.03762", parseArxiv)).toEqual({
            kind: "arxiv",
            ref: "1706.03762",
        });
        expect(inputFromLink("https://doi.org/10.1145/3292500.3330701", parseArxiv)).toEqual({
            kind: "doi",
            doi: "10.1145/3292500.3330701",
        });
        expect(inputFromLink("example.org/post", parseArxiv)).toEqual({
            kind: "url",
            url: "https://example.org/post",
        });
        expect(inputFromLink("not a link", parseArxiv)).toBeNull();
        expect(inputFromLink("  ", parseArxiv)).toBeNull();
    });
});

describe("routeIngest", () => {
    it("routes arXiv ids, arXiv DOIs and arXiv links to arXiv", () => {
        const arxiv = { kind: "arxiv", arxivId: "1706.03762", version: null };
        expect(routeIngest({ kind: "arxiv", ref: "1706.03762" }, parseArxiv)).toEqual(arxiv);
        expect(routeIngest({ kind: "doi", doi: "10.48550/arXiv.1706.03762" }, parseArxiv)).toEqual(
            arxiv,
        );
        expect(
            routeIngest({ kind: "url", url: "https://arxiv.org/abs/1706.03762v7" }, parseArxiv),
        ).toEqual({
            ...arxiv,
            version: "v7",
        });
    });

    it("says what needs the server", () => {
        expect(routeIngest({ kind: "doi", doi: "10.1145/1" }, parseArxiv)).toEqual({
            kind: "needs_server",
            message: NEEDS_SERVER.doi,
        });
        expect(routeIngest({ kind: "url", url: "https://example.org" }, parseArxiv)).toEqual({
            kind: "needs_server",
            message: NEEDS_SERVER.url,
        });
        const pdf = { kind: "pdf" as const, fileUri: "file:///a.pdf", fileName: "a.pdf", bytes: 1 };
        expect(routeIngest(pdf, parseArxiv).kind).toBe("needs_server");
        expect(routeIngest({ kind: "scan", pageUris: [] }, parseArxiv)).toEqual({
            kind: "needs_server",
            message: NEEDS_SERVER.scan,
        });
        expect(connectorMessage("Zotero")).toBe("Zotero can't be connected in this version yet.");
    });

    it("rejects what it can't use", () => {
        expect(routeIngest({ kind: "arxiv", ref: "hello" }, parseArxiv)).toEqual({
            kind: "invalid",
            message: INVALID_LINK,
        });
        expect(routeIngest({ kind: "url", url: "not a url" }, parseArxiv).kind).toBe("invalid");
        expect(routeIngest({ kind: "paste", text: "  " }, parseArxiv)).toEqual({
            kind: "invalid",
            message: EMPTY_PASTE,
        });
        expect(routeIngest({ kind: "paste", text: " Hi. ", title: " " }, parseArxiv)).toEqual({
            kind: "paste",
            text: "Hi.",
            title: null,
        });
    });
});
