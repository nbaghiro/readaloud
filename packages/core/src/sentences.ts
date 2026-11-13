/**
 * Sentence boundaries in English technical prose. A boundary is a full stop, question mark or
 * exclamation mark, then any closing quotes or brackets, then space, then something that can start
 * a sentence. Abbreviations common in papers, initials, decimals and list numbers don't end one.
 */

export type TextRange = { start: number; end: number };

const ABBREVIATIONS = new Set([
    "al",
    "e.g",
    "i.e",
    "cf",
    "vs",
    "viz",
    "approx",
    "resp",
    "fig",
    "figs",
    "eq",
    "eqs",
    "eqn",
    "sec",
    "secs",
    "sect",
    "tab",
    "tbl",
    "ref",
    "refs",
    "ch",
    "chap",
    "no",
    "nos",
    "vol",
    "pp",
    "thm",
    "lem",
    "prop",
    "def",
    "cor",
    "alg",
    "app",
    "appx",
    "dr",
    "mr",
    "mrs",
    "ms",
    "prof",
    "st",
    "jr",
    "sr",
    "inc",
    "ltd",
    "dept",
    "univ",
    "est",
]);

/** Words that come before a letter used as a label, not an initial. */
const LABELLED = new Set([
    "appendix",
    "section",
    "table",
    "figure",
    "algorithm",
    "theorem",
    "lemma",
    "part",
    "step",
    "type",
    "class",
    "model",
    "phase",
    "stage",
    "case",
    "option",
]);

const CLOSERS = new Set([")", "]", "}", '"', "'", "”", "’", "»"]);
const OPENERS = new Set(["(", "[", '"', "'", "“", "‘", "«"]);

function startsSentence(text: string, at: number): boolean {
    let i = at;
    while (i < text.length && OPENERS.has(text[i] ?? "")) i += 1;
    const ch = text[i];
    if (ch === undefined) return false;
    return /[\p{Lu}\p{N}]/u.test(ch);
}

/** The word just before the full stop at `dot`, lower-cased, keeping inner dots ("e.g"). */
function wordBefore(text: string, dot: number): string {
    let i = dot;
    while (i > 0 && /[\p{L}.]/u.test(text[i - 1] ?? "")) i -= 1;
    return text.slice(i, dot).toLowerCase();
}

function isListNumber(text: string, dot: number): boolean {
    let i = dot;
    while (i > 0 && /\d/.test(text[i - 1] ?? "")) i -= 1;
    if (i === dot) return false;
    const before = text.slice(0, i);
    return before.trim() === "" || /\n\s*$/.test(before);
}

function isBoundary(text: string, mark: number): boolean {
    if (text[mark] !== ".") return true;
    if (text[mark + 1] === ".") return false;
    const word = wordBefore(text, mark);
    if (ABBREVIATIONS.has(word)) return false;
    // Initials: "J. Smith", "R.S. Hamilton".
    if (/^(?:\p{L}\.)*\p{Lu}$/u.test(word.length > 0 ? text.slice(mark - word.length, mark) : "")) {
        // "Appendix D." and "Table A." end sentences; "J. Smith" doesn't.
        const before = /(\p{L}+)\s+\p{Lu}$/u.exec(text.slice(0, mark))?.[1]?.toLowerCase();
        return before !== undefined && LABELLED.has(before);
    }
    if (isListNumber(text, mark)) return false;
    return true;
}

/** The range of each sentence in `text`, trimmed of surrounding space, in order. */
export function sentenceRanges(text: string): TextRange[] {
    const ranges: TextRange[] = [];
    let start = 0;
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (ch !== "." && ch !== "?" && ch !== "!") continue;
        let end = i + 1;
        while (end < text.length && (text[end] === "." || text[end] === "!" || text[end] === "?")) {
            end += 1;
        }
        while (end < text.length && CLOSERS.has(text[end] ?? "")) end += 1;
        let next = end;
        while (next < text.length && /\s/.test(text[next] ?? "")) next += 1;
        if (next === end || next >= text.length) {
            i = end - 1;
            continue;
        }
        if (isBoundary(text, i) && startsSentence(text, next)) {
            ranges.push({ start, end });
            start = next;
        }
        i = end - 1;
    }
    if (text.slice(start).trim() !== "") ranges.push({ start, end: text.length });
    return ranges
        .map((range) => {
            let { start: s, end: e } = range;
            while (s < e && /\s/.test(text[s] ?? "")) s += 1;
            while (e > s && /\s/.test(text[e - 1] ?? "")) e -= 1;
            return { start: s, end: e };
        })
        .filter((range) => range.end > range.start);
}

/** `text` split into sentences, each trimmed. */
export function splitSentences(text: string): string[] {
    return sentenceRanges(text).map((range) => text.slice(range.start, range.end));
}
