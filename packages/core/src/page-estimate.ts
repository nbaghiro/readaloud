/**
 * The page a share of the way through the reading falls on, 1 to `pageCount`, for the running
 * head and "page 4 of 14". An estimate until real page geometry exists.
 */
export function estimatePage(fraction: number, pageCount: number | null): number {
    const pages = Math.max(1, pageCount ?? 1);
    const share = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
    return Math.min(pages, 1 + Math.floor(share * pages));
}

/** Where the line being read sits on the estimated page, 0 to 1 from the top. */
export function pagePosition(fraction: number, pageCount: number | null): number {
    const pages = Math.max(1, pageCount ?? 1);
    const share = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
    const within = share * pages - Math.floor(share * pages);
    return share >= 1 ? 1 : within;
}

/** Words per printed page across the demo papers (text only), for papers with no page count. */
const WORDS_PER_PAGE = 330;

/** A page count from the paper's words, when its source gave none. */
export function estimatePageCount(words: number): number {
    return Math.max(1, Math.round(words / WORDS_PER_PAGE));
}
