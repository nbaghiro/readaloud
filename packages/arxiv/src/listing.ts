import { ServiceError } from "@readaloud/core/service-error";
import { type ArxivEntry, parseAtomFeed } from "./atom-feed.ts";
import { type RequestOptions, getText } from "./request.ts";

/** Paper lists from arXiv's public API, for Discover. */

const API = "https://export.arxiv.org/api/query";

/** Words on a typical arXiv page, and the listening pace the app assumes before it measures one. */
const WORDS_PER_PAGE = 600;
const WORDS_PER_MINUTE = 165;

/** Categories for "For you" when the library is empty and no fields were chosen. */
export const DEFAULT_CATEGORIES = ["cs.LG", "cs.CL", "stat.ML"];

/** Below this many arXiv papers in the library, "For you" follows the chosen fields. */
export const FIELDS_UNTIL_PAPERS = 3;

/** arXiv archives that are only searchable through their categories ("math" is "math.*"). */
const ARCHIVES = new Set(["math", "physics", "cs", "q-bio", "q-fin", "stat", "econ", "eess"]);

export function queryUrl(params: {
    search: string;
    max: number;
    start?: number;
    newest?: boolean;
}): string {
    const parts = [
        `search_query=${encodeURIComponent(params.search)}`,
        `start=${params.start ?? 0}`,
        `max_results=${params.max}`,
    ];
    if (params.newest === true) parts.push("sortBy=submittedDate", "sortOrder=descending");
    return `${API}?${parts.join("&")}`;
}

/** "cat:cs.LG OR cat:cs.CL", with a whole archive as "cat:math.*". */
export function categoryQuery(categories: readonly string[]): string {
    return categories.map((c) => (ARCHIVES.has(c) ? `cat:${c}.*` : `cat:${c}`)).join(" OR ");
}

/** About how long a paper takes to hear, from its page count. */
export function listeningMinutes(pageCount: number): number {
    return Math.max(1, Math.round((pageCount * WORDS_PER_PAGE) / WORDS_PER_MINUTE));
}

/** Papers short enough for "Under 15 minutes": six pages or fewer, as their comment says. */
export function shortReads(entries: readonly ArxivEntry[], maxPages = 6): ArxivEntry[] {
    return entries.filter((e) => e.pageCount !== null && e.pageCount <= maxPages);
}

/**
 * The categories "For you" lists: those of the chosen fields while the library holds fewer than
 * `FIELDS_UNTIL_PAPERS` arXiv papers, then the library's own, most common first. With neither,
 * the defaults.
 */
export function forYouCategories(
    libraryCategories: readonly string[][],
    fieldCategories: readonly string[] = [],
    limit = 3,
): string[] {
    if (fieldCategories.length > 0 && libraryCategories.length < FIELDS_UNTIL_PAPERS) {
        return [...fieldCategories];
    }
    const counts = new Map<string, number>();
    for (const categories of libraryCategories) {
        const primary = categories[0];
        if (primary !== undefined) counts.set(primary, (counts.get(primary) ?? 0) + 1);
    }
    if (counts.size === 0) return [...DEFAULT_CATEGORIES];
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([category]) => category);
}

async function list(url: string, options: RequestOptions): Promise<ArxivEntry[]> {
    const { status, body } = await getText(url, options);
    if (status !== 200)
        throw new ServiceError("network", "arXiv didn't answer. Try again in a minute.");
    return parseAtomFeed(body);
}

/** Newest submissions in any of `categories`. */
export function newestIn(
    categories: readonly string[],
    max: number,
    options: RequestOptions = {},
): Promise<ArxivEntry[]> {
    return list(queryUrl({ search: categoryQuery(categories), max, newest: true }), options);
}

/** A search over titles, abstracts and authors. */
export function searchArxiv(
    query: string,
    max: number,
    options: RequestOptions = {},
): Promise<ArxivEntry[]> {
    const terms = query
        .trim()
        .split(/\s+/)
        .filter((t) => t !== "")
        .map((t) => `all:${t.replace(/[^\p{L}\p{N}.-]/gu, "")}`)
        .filter((t) => t !== "all:");
    if (terms.length === 0) return Promise.resolve([]);
    return list(queryUrl({ search: terms.join(" AND "), max }), options);
}
