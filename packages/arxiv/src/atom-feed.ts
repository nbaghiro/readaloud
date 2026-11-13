import type { Author } from "@readaloud/core/document";
import { type Element, collapse, elementChildren, findAll, parseXml, textContent } from "./dom.ts";
import { parseArxivId } from "./arxiv-id.ts";

/** One entry of an arXiv API (Atom) feed, as the app uses it. */
export type ArxivEntry = {
    arxivId: string;
    version: string | null;
    title: string;
    /** The abstract as arXiv has it, which may hold TeX between dollar signs. */
    abstract: string;
    authors: Author[];
    /** ISO date (YYYY-MM-DD) of the first version. */
    published: string | null;
    updated: string | null;
    /** Primary category first. */
    categories: string[];
    comment: string | null;
    doi: string | null;
    /** From the comment ("15 pages, 5 figures"), when it says. */
    pageCount: number | null;
};

function child(entry: Element, name: string): Element | undefined {
    return elementChildren(entry).find((e) => e.name === name);
}

function text(entry: Element, name: string): string | null {
    const found = child(entry, name);
    if (found === undefined) return null;
    const value = collapse(textContent(found));
    return value === "" ? null : value;
}

/** "15 pages, 5 figures" gives 15; "10+3 pages" gives 13. */
export function pageCountFromComment(comment: string | null): number | null {
    if (comment === null) return null;
    const match = /(\d+)\s*(?:\+\s*(\d+)\s*)?(?:pages|pp\.?|page)\b/i.exec(comment);
    if (match?.[1] === undefined) return null;
    return Number(match[1]) + (match[2] === undefined ? 0 : Number(match[2]));
}

function entryFrom(entry: Element): ArxivEntry | null {
    const idUrl = text(entry, "id") ?? "";
    const id = parseArxivId(idUrl);
    if (id === null) return null;
    const title = text(entry, "title");
    if (title === null || title === "Error") return null;
    const primary = child(entry, "arxiv:primary_category")?.attribs["term"];
    const categories = elementChildren(entry)
        .filter((e) => e.name === "category")
        .map((e) => e.attribs["term"] ?? "")
        .filter((term) => term !== "");
    const ordered =
        primary === undefined ? categories : [primary, ...categories.filter((c) => c !== primary)];
    const comment = text(entry, "arxiv:comment");
    return {
        arxivId: id.id,
        version: id.version,
        title,
        abstract: text(entry, "summary") ?? "",
        authors: elementChildren(entry)
            .filter((e) => e.name === "author")
            .map((author) => {
                const name = text(author, "name") ?? "";
                const affiliation = text(author, "arxiv:affiliation");
                return affiliation === null ? { name } : { name, affiliation };
            })
            .filter((a) => a.name !== ""),
        published: text(entry, "published")?.slice(0, 10) ?? null,
        updated: text(entry, "updated")?.slice(0, 10) ?? null,
        categories: [...new Set(ordered)],
        comment,
        doi: text(entry, "arxiv:doi"),
        pageCount: pageCountFromComment(comment),
    };
}

/** Every paper in an arXiv API response. Error entries are left out. */
export function parseAtomFeed(xml: string): ArxivEntry[] {
    const roots = parseXml(xml);
    return findAll(roots, (e) => e.name === "entry")
        .map(entryFrom)
        .filter((e): e is ArxivEntry => e !== null);
}
