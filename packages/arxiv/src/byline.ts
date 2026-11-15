import type { Author } from "@readaloud/core/document";

/** Bylines and running heads, written the way the library and the reader show them. */

const PARTICLES = new Set(["van", "von", "de", "der", "den", "du", "da", "di", "le", "la"]);

export function surname(name: string): string {
    const words = name
        .replace(/\s*\(.*?\)\s*/g, " ")
        .replace(/,?\s+(?:Jr|Sr|II|III)\.?$/, "")
        .trim()
        .split(/\s+/);
    let index = words.length - 1;
    while (index > 0 && PARTICLES.has((words[index - 1] ?? "").toLowerCase())) index -= 1;
    return words.slice(index).join(" ");
}

/** "Perelman", "Gu and Dao", "Ho, Jain and Abbeel", "Vaswani, Shazeer, Parmar et al." */
export function bylineFor(authors: readonly Author[]): string {
    const names = authors.map((a) => surname(a.name)).filter((n) => n !== "");
    if (names.length === 0) return "";
    if (names.length === 1) return names[0] ?? "";
    if (names.length <= 3) return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return `${names.slice(0, 3).join(", ")} et al.`;
}

/**
 * For a narrow line such as the reader's top bar: up to three authors as `bylineFor` writes them,
 * and more as the first author "et al.", so the list is never cut off part-way through a name.
 */
export function shortBylineFor(authors: readonly Author[]): string {
    const names = authors.map((a) => surname(a.name)).filter((n) => n !== "");
    if (names.length <= 3) return bylineFor(authors);
    return `${names[0]} et al.`;
}

const MAX_SHORT = 48;
const CUT_WORDS = /\s(?:for|with|via|using|of|in|on|and|from|through|towards?)\s/i;

/** The running head: the part before a colon, or the title cut before "for", "with" and so on. */
export function shortTitleFor(title: string): string {
    const clean = title.replace(/\s+/g, " ").trim();
    const colon = clean.indexOf(":");
    if (colon > 0 && colon <= MAX_SHORT) return clean.slice(0, colon).trim();
    if (clean.length <= MAX_SHORT) return clean;
    const cut = CUT_WORDS.exec(clean);
    if (
        cut !== null &&
        cut.index > 0 &&
        cut.index <= MAX_SHORT &&
        clean.slice(0, cut.index).includes(" ")
    ) {
        return clean.slice(0, cut.index);
    }
    const words = clean.split(" ");
    let short = "";
    for (const word of words) {
        if ((short + " " + word).trim().length > MAX_SHORT) break;
        short = (short + " " + word).trim();
    }
    return short.replace(/[,;:\s]+$/, "");
}
