import { describe, expect, it } from "vitest";
import { formatArxivId, parseArxivId } from "./arxiv-id.ts";

describe("parseArxivId", () => {
    it("reads bare modern and legacy ids", () => {
        expect(parseArxivId("1706.03762")).toEqual({ id: "1706.03762", version: null });
        expect(parseArxivId("2312.00752v2")).toEqual({ id: "2312.00752", version: "v2" });
        expect(parseArxivId("math/0211159")).toEqual({ id: "math/0211159", version: null });
        expect(parseArxivId(" arXiv:1412.6980v9 ")).toEqual({ id: "1412.6980", version: "v9" });
    });

    it("reads links to the abstract, PDF and HTML pages", () => {
        expect(parseArxivId("https://arxiv.org/abs/1706.03762v7")?.id).toBe("1706.03762");
        expect(parseArxivId("arxiv.org/pdf/2205.14135.pdf")?.id).toBe("2205.14135");
        expect(parseArxivId("https://arxiv.org/html/2309.06180v1/")?.version).toBe("v1");
        expect(parseArxivId("https://ar5iv.labs.arxiv.org/html/1512.03385")?.id).toBe("1512.03385");
        expect(parseArxivId("http://export.arxiv.org/abs/math/0211159")?.id).toBe("math/0211159");
    });

    it("reads arXiv's own DOIs", () => {
        expect(parseArxivId("10.48550/arXiv.1706.03762")?.id).toBe("1706.03762");
        expect(parseArxivId("https://doi.org/10.48550/arXiv.2312.00752")?.id).toBe("2312.00752");
    });

    it("rejects anything else", () => {
        expect(parseArxivId("10.1038/nature14539")).toBeNull();
        expect(parseArxivId("https://example.org/abs/1706.03762")).toBeNull();
        expect(parseArxivId("hello")).toBeNull();
        expect(parseArxivId("1706.037")).toBeNull();
    });

    it("formats with and without a version", () => {
        expect(formatArxivId({ id: "1706.03762", version: "v7" })).toBe("1706.03762v7");
        expect(formatArxivId({ id: "math/0211159", version: null })).toBe("math/0211159");
    });
});
