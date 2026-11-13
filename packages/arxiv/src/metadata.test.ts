import { describe, expect, it } from "vitest";
import { pageCountFromComment, parseAtomFeed } from "./atom-feed.ts";
import { licenseFromUrl, licenseRecordUrl, metadataUrl, parseLicenseRecord } from "./metadata.ts";
import { savedPage } from "./saved-page.ts";

describe("parseAtomFeed", () => {
    it("reads a paper's metadata from the API", () => {
        const [entry] = parseAtomFeed(savedPage("1706.03762/api.xml"));
        expect(entry).toMatchObject({
            arxivId: "1706.03762",
            version: "v7",
            title: "Attention Is All You Need",
            published: "2017-06-12",
            categories: ["cs.CL", "cs.LG"],
            comment: "15 pages, 5 figures",
            pageCount: 15,
        });
        expect(entry?.authors.length).toBe(8);
        expect(entry?.authors[0]).toEqual({ name: "Ashish Vaswani" });
        expect(entry?.abstract).toMatch(/^The dominant sequence transduction models/);
    });

    it("leaves out error entries and returns nothing for an empty feed", () => {
        const error = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/api/errors#incorrect_id_format_for_1234</id><title>Error</title></entry></feed>`;
        expect(parseAtomFeed(error)).toEqual([]);
        expect(parseAtomFeed(`<feed xmlns="http://www.w3.org/2005/Atom"></feed>`)).toEqual([]);
    });
});

describe("pageCountFromComment", () => {
    it("finds the page count", () => {
        expect(pageCountFromComment("15 pages, 5 figures")).toBe(15);
        expect(pageCountFromComment("10+3 pages")).toBe(13);
        expect(pageCountFromComment("Accepted at ICLR")).toBe(null);
        expect(pageCountFromComment(null)).toBe(null);
    });
});

describe("licences", () => {
    it("reads the licence from an OAI-PMH record", () => {
        const url = parseLicenseRecord(savedPage("2312.00752/oai.xml"));
        expect(url).toBe("http://creativecommons.org/licenses/by/4.0/");
        expect(licenseFromUrl(url)).toBe("cc-by-4.0");
    });

    it("names each licence arXiv uses, and none when there's none", () => {
        expect(licenseFromUrl("http://arxiv.org/licenses/nonexclusive-distrib/1.0/")).toBe(
            "arxiv-nonexclusive-1.0",
        );
        expect(licenseFromUrl("http://creativecommons.org/licenses/by-nc-sa/4.0/")).toBe(
            "cc-by-nc-sa-4.0",
        );
        expect(licenseFromUrl("http://creativecommons.org/publicdomain/zero/1.0/")).toBe("cc0-1.0");
        expect(licenseFromUrl(null)).toBe("none");
        expect(parseLicenseRecord("<OAI-PMH><GetRecord></GetRecord></OAI-PMH>")).toBe(null);
    });
});

it("builds the request URLs", () => {
    expect(metadataUrl("math/0211159")).toBe(
        "https://export.arxiv.org/api/query?id_list=math%2F0211159",
    );
    expect(licenseRecordUrl("2312.00752")).toBe(
        "https://oaipmh.arxiv.org/oai?verb=GetRecord&metadataPrefix=arXiv&identifier=oai:arXiv.org:2312.00752",
    );
});
