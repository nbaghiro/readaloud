import type { IngestInput } from "./ingest.ts";

/**
 * Which path an input takes. Everything arXiv can give is handled on the phone; sources that need
 * the backend end in `needs_server` with a message that says what the person can do instead.
 */

export type ArxivParser = (ref: string) => { id: string; version: string | null } | null;

export type IngestRoute =
    | { kind: "arxiv"; arxivId: string; version: string | null }
    | { kind: "paste"; text: string; title: string | null }
    | { kind: "needs_server"; message: string }
    | { kind: "invalid"; message: string };

export const INVALID_LINK = "That doesn't look like an arXiv link, a DOI or a web address.";
export const EMPTY_PASTE = "There's no text to add. Paste some text and try again.";

export const NEEDS_SERVER = {
    doi: "Papers by DOI can't be added in this version yet. If it's on arXiv, paste its arXiv link instead.",
    url: "Web pages can't be added in this version yet. You can paste the article's text instead.",
    pdf: "PDFs can't be read in this version yet. If the paper is on arXiv, paste its arXiv link instead.",
    scan: "Scanned pages can't be read in this version yet. You can add a paper by its arXiv link, or paste its text.",
} as const;

/** For Zotero, Google Drive and Dropbox, which the screens offer but don't start a job for. */
export function connectorMessage(name: string): string {
    return `${name} can't be connected in this version yet.`;
}

const DOI = /^10\.\d{4,9}\/\S+$/;
const DOI_PREFIX = /^(?:https?:\/\/)?(?:dx\.)?(?:doi\.org\/|doi:\s*)/i;
const WEB = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/:?#]\S*)?$/i;

function cleanDoi(text: string): string | null {
    const doi = text.trim().replace(DOI_PREFIX, "");
    return DOI.test(doi) ? doi : null;
}

function cleanUrl(text: string): string | null {
    const url = text.trim();
    if (!WEB.test(url)) return null;
    return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

/** What the person typed or pasted into "Paste a link", as an input, or null when it's none. */
export function inputFromLink(text: string, parseArxiv: ArxivParser): IngestInput | null {
    const trimmed = text.trim();
    if (trimmed === "") return null;
    if (parseArxiv(trimmed) !== null) return { kind: "arxiv", ref: trimmed };
    const doi = cleanDoi(trimmed);
    if (doi !== null) return { kind: "doi", doi };
    const url = cleanUrl(trimmed);
    return url === null ? null : { kind: "url", url };
}

export function routeIngest(input: IngestInput, parseArxiv: ArxivParser): IngestRoute {
    const arxiv = (ref: string): IngestRoute | null => {
        const id = parseArxiv(ref);
        return id === null ? null : { kind: "arxiv", arxivId: id.id, version: id.version };
    };
    switch (input.kind) {
        case "arxiv":
            return arxiv(input.ref) ?? { kind: "invalid", message: INVALID_LINK };
        case "doi":
            if (cleanDoi(input.doi) === null) return { kind: "invalid", message: INVALID_LINK };
            return arxiv(input.doi) ?? { kind: "needs_server", message: NEEDS_SERVER.doi };
        case "url": {
            const fromArxiv = arxiv(input.url);
            if (fromArxiv !== null) return fromArxiv;
            if (cleanDoi(input.url) !== null)
                return { kind: "needs_server", message: NEEDS_SERVER.doi };
            if (cleanUrl(input.url) === null) return { kind: "invalid", message: INVALID_LINK };
            return { kind: "needs_server", message: NEEDS_SERVER.url };
        }
        case "paste": {
            const text = input.text.trim();
            if (text === "") return { kind: "invalid", message: EMPTY_PASTE };
            return { kind: "paste", text, title: input.title?.trim() || null };
        }
        case "pdf":
            return { kind: "needs_server", message: NEEDS_SERVER.pdf };
        case "scan":
            return { kind: "needs_server", message: NEEDS_SERVER.scan };
    }
}
