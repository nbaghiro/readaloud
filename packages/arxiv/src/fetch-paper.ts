import type { ArxivLicense } from "@readaloud/core/document";
import { ServiceError, isServiceError } from "@readaloud/core/service-error";
import { type ArxivId, parseArxivId } from "./arxiv-id.ts";
import { type ArxivMetadata, fetchLicense, fetchMetadata } from "./metadata.ts";
import { type ParsedPaper, parsePaper } from "./parse.ts";
import { type RequestOptions, getText } from "./request.ts";

/**
 * A paper from arXiv, start to finish: metadata and licence, then the full text from
 * arxiv.org/html, falling back to ar5iv when there's no HTML or it parses to almost nothing (a
 * paper whose HTML only links to its PDF, for example).
 */

export type FetchStage = "metadata" | "download" | "parse";

export type FetchPaperOptions = RequestOptions & {
    /** The id the document gets. */
    id: string;
    /** Called as each stage starts, for the Processing screen's steps. */
    onStage?: (stage: FetchStage) => void;
    /** Below this many words of body text, a page counts as having no text. */
    minWords?: number;
};

export type FetchedPaper = ParsedPaper & {
    metadata: ArxivMetadata;
    license: ArxivLicense;
    htmlUrl: string;
};

export const MIN_WORDS = 500;

export const NO_HTML_MESSAGE =
    "arXiv doesn't have a readable web version of this paper yet. You can paste its text instead.";
export const PARSE_MESSAGE =
    "This paper's HTML couldn't be read. You can try again, or paste the text instead.";

export function htmlUrls(id: ArxivId): string[] {
    const ref = `${id.id}${id.version ?? ""}`;
    return [`https://arxiv.org/html/${ref}`, `https://ar5iv.labs.arxiv.org/html/${ref}`];
}

export async function fetchPaper(
    ref: string | ArxivId,
    options: FetchPaperOptions,
): Promise<FetchedPaper> {
    const id = typeof ref === "string" ? parseArxivId(ref) : ref;
    if (id === null)
        throw new ServiceError("invalid", "That doesn't look like an arXiv ID or link.");
    const minWords = options.minWords ?? MIN_WORDS;

    options.onStage?.("metadata");
    const metadata = await fetchMetadata(id.id, options);
    let license: ArxivLicense = "none";
    try {
        license = await fetchLicense(id.id, options);
    } catch (error) {
        if (isServiceError(error, "cancelled")) throw error;
    }

    let best: (ParsedPaper & { htmlUrl: string }) | null = null;
    let parseFailed = false;
    for (const htmlUrl of htmlUrls(id)) {
        options.onStage?.("download");
        const { status, body } = await getText(htmlUrl, options);
        if (status !== 200) continue;
        options.onStage?.("parse");
        try {
            const parsed = parsePaper(body, {
                id: options.id,
                arxivId: id.id,
                version: id.version ?? metadata.version,
                htmlUrl,
                license,
                metadata,
            });
            if (best === null || parsed.words > best.words) best = { ...parsed, htmlUrl };
            if (parsed.words >= minWords) break;
        } catch {
            parseFailed = true;
        }
    }
    if (best === null || best.words < minWords) {
        if (parseFailed && best === null) throw new ServiceError("unknown", PARSE_MESSAGE);
        throw new ServiceError("not_found", NO_HTML_MESSAGE);
    }
    return { ...best, metadata, license };
}
