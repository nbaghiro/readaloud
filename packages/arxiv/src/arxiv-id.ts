/**
 * arXiv identifiers, from whatever the person pastes: a bare id, "arXiv:" prefixed, or a link to
 * the abstract, PDF or HTML page on arxiv.org, export.arxiv.org or ar5iv, or arXiv's own DOI
 * (10.48550/arXiv.<id>).
 */

export type ArxivId = {
    /** Without the version: "1706.03762", "math/0211159". */
    id: string;
    /** "v7", or null for the latest. */
    version: string | null;
};

const MODERN = /^(\d{4}\.\d{4,5})(v\d+)?$/;
const LEGACY = /^([a-z][a-z-]*(?:\.[A-Z]{2})?\/\d{7})(v\d+)?$/;
const HOSTS = /^(?:www\.|export\.)?arxiv\.org$|^ar5iv(?:\.labs)?\.arxiv\.org$|^ar5iv\.org$/;
const LINK = /^(?:https?:\/\/)?([^/?#]+)(\/[^?#]*)?(?:[?#].*)?$/i;
const PATHS = /^\/(?:abs|pdf|html|format)\/(.+?)(?:\.pdf)?\/?$/;

function bare(text: string): ArxivId | null {
    const match = MODERN.exec(text) ?? LEGACY.exec(text);
    if (match === null || match[1] === undefined) return null;
    return { id: match[1], version: match[2] ?? null };
}

/** The arXiv id in `input`, or null when it isn't one. */
export function parseArxivId(input: string): ArxivId | null {
    const text = input
        .trim()
        .replace(/^(?:https?:\/\/)?(?:dx\.)?(?:doi\.org\/)?10\.48550\/arxiv\./i, "")
        .replace(/^arxiv:\s*/i, "");
    const direct = bare(text);
    if (direct !== null) return direct;
    // Parsed by hand: React Native's URL lacks hostname and pathname.
    const link = LINK.exec(text);
    if (link === null || link[1] === undefined || link[2] === undefined) return null;
    if (!HOSTS.test(link[1].toLowerCase())) return null;
    const path = PATHS.exec(link[2]);
    return path?.[1] === undefined ? null : bare(decodeURIComponent(path[1]));
}

/** "1706.03762v7" or "1706.03762". */
export function formatArxivId(value: ArxivId): string {
    return value.version === null ? value.id : `${value.id}${value.version}`;
}
