import type { Sentence } from "./document.ts";
import type { SkipSettings } from "./library-sync.ts";
import { texToSpeech } from "./tex-speech.ts";

/** Raised whenever the spoken text for the same document and settings could change. */
export const SPEECH_VERSION = 3;

/**
 * A word in the spoken text and where it came from on the page: the span, and the word within
 * that span's shown text (counted by whitespace). Maths and citations map to word 0 of their span,
 * so the whole span lights up. Null for text that replaces the spans (`sentence.spoken`).
 */
export type SpokenWord = {
    start: number;
    length: number;
    source: { span: number; word: number } | null;
};

export type SpokenSentence = { text: string; words: SpokenWord[] };

type Owner = { span: number; word: number } | null;

/** Shown words of a span's text, counted the way the reader splits them. */
export function shownWords(text: string): string[] {
    return text.split(/\s+/).filter((word) => word.length > 0);
}

/**
 * What's read for a sentence, with a map from every spoken word back to the page. Citations are
 * dropped while they're skipped (and the space before the punctuation that followed them goes),
 * read as their `spoken` text otherwise. A skipped citation that the sentence uses as a noun ("as
 * shown in [12].") is still read, so the sentence doesn't stop on "in". Footnote markers are never
 * read. URLs are read as "a link to" their host, and arXiv preprint numbers are left out.
 */
export function spokenSentence(
    sentence: Pick<Sentence, "spans" | "spoken">,
    skips: Pick<SkipSettings, "citations">,
): SpokenSentence {
    if (sentence.spoken !== undefined) {
        const text = sentence.spoken.replace(/\s+/g, " ").trim();
        return {
            text,
            words: wordsOf(
                text,
                Array.from(text, () => null),
            ),
        };
    }
    let raw = "";
    const owners: Owner[] = [];
    const add = (piece: string, owner: (offset: number) => Owner) => {
        for (let i = 0; i < piece.length; i += 1) owners.push(owner(i));
        raw += piece;
    };
    sentence.spans.forEach((span, index) => {
        switch (span.kind) {
            case "math":
                add(` ${span.spoken ?? texToSpeech(span.tex)} `, () => ({ span: index, word: 0 }));
                break;
            case "citation":
                if (!skips.citations || isNoun(sentence.spans, index)) {
                    add(` ${span.spoken} `, () => ({ span: index, word: 0 }));
                }
                break;
            case "footnoteMark":
                break;
            default: {
                const counts = wordCounts(span.text);
                for (const piece of readable(span.text)) {
                    add(piece.text, (offset) => ({
                        span: index,
                        word: counts[piece.from + Math.min(offset, piece.length - 1)] ?? 0,
                    }));
                }
            }
        }
    });
    const { text, kept } = tidy(raw, owners);
    return { text, words: wordsOf(text, kept) };
}

/** Words after which a citation is the thing being pointed to, not an aside. */
const POINTERS = new Set([
    "in",
    "by",
    "of",
    "to",
    "from",
    "following",
    "follow",
    "follows",
    "see",
    "as",
    "than",
    "like",
    "with",
    "using",
    "use",
    "per",
    "via",
]);

/**
 * Whether a citation stands for a noun: it comes straight after a pointing word and before
 * punctuation or the end, as in "as suggested by [7]." Runs like "[3], [4]" count as one.
 */
function isNoun(spans: Sentence["spans"], index: number): boolean {
    const skippable = (span: Sentence["spans"][number] | undefined) =>
        span !== undefined &&
        (span.kind === "citation" ||
            span.kind === "footnoteMark" ||
            (span.kind === "text" && /^[\s,;]*$/.test(span.text)));
    let next = index + 1;
    while (skippable(spans[next])) next += 1;
    const after = spans[next];
    const following = after === undefined ? "" : "text" in after ? after.text : "x";
    if (!/^\s*(?:[.,;:!?)]|$)/.test(following)) return false;
    let before = index - 1;
    while (skippable(spans[before])) before -= 1;
    const previous = spans[before];
    if (previous === undefined || !("text" in previous)) return false;
    const last = /(\p{L}+)[\s(]*$/u.exec(previous.text)?.[1]?.toLowerCase();
    return last !== undefined && POINTERS.has(last);
}

type Piece = { text: string; from: number; length: number };

const URL = /\b(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)\]]/gi;
const ARXIV_NUMBER = /\b(?:arXiv preprint )?arXiv:\s*\S+?(?=[,.;]?(?:\s|$))/g;

/**
 * A text span as it's read: URLs become "a link to <host>", "arXiv preprint arXiv:1308.0850"
 * becomes "arXiv preprint" and a bare "arXiv:1302.4389" becomes "arXiv". Each piece remembers where it came from on the page.
 */
function readable(text: string): Piece[] {
    const pieces: Piece[] = [];
    let at = 0;
    const replacements: { start: number; end: number; spoken: string }[] = [];
    for (const match of text.matchAll(URL)) {
        const host = /^(?:https?:\/\/)?(?:www\.)?([^/:?#]+)/i.exec(match[0])?.[1] ?? "";
        replacements.push({
            start: match.index,
            end: match.index + match[0].length,
            spoken: host === "" ? "a link" : `a link to ${host}`,
        });
    }
    for (const match of text.matchAll(ARXIV_NUMBER)) {
        replacements.push({
            start: match.index,
            end: match.index + match[0].length,
            spoken: match[0].startsWith("arXiv preprint") ? "arXiv preprint" : "arXiv",
        });
    }
    replacements.sort((a, b) => a.start - b.start);
    for (const replacement of replacements) {
        if (replacement.start < at) continue;
        if (replacement.start > at) {
            pieces.push({
                text: text.slice(at, replacement.start),
                from: at,
                length: replacement.start - at,
            });
        }
        pieces.push({
            text: replacement.spoken,
            from: replacement.start,
            length: 1,
        });
        at = replacement.end;
    }
    if (at < text.length) pieces.push({ text: text.slice(at), from: at, length: text.length - at });
    return pieces;
}

/** For each character, how many shown words start before it (so the word it belongs to). */
function wordCounts(text: string): number[] {
    const counts: number[] = [];
    let words = -1;
    let inWord = false;
    for (const char of text) {
        const space = /\s/.test(char);
        if (!space && !inWord) words += 1;
        inWord = !space;
        counts.push(Math.max(0, words));
        // Characters outside the BMP take two code units.
        if (char.length > 1) counts.push(Math.max(0, words));
    }
    return counts;
}

/** Folds whitespace, trims, and drops spaces left before closing punctuation. */
function tidy(raw: string, owners: Owner[]): { text: string; kept: Owner[] } {
    let text = "";
    const kept: Owner[] = [];
    for (let i = 0; i < raw.length; i += 1) {
        const char = raw[i] ?? "";
        if (/\s/.test(char)) {
            if (text.length > 0 && !text.endsWith(" ")) {
                text += " ";
                kept.push(null);
            }
            continue;
        }
        if (/[.,;:!?)\]]/.test(char) && text.endsWith(" ")) {
            text = text.slice(0, -1);
            kept.pop();
        }
        text += char;
        kept.push(owners[i] ?? null);
    }
    if (text.endsWith(" ")) {
        text = text.slice(0, -1);
        kept.pop();
    }
    return { text, kept };
}

function wordsOf(text: string, owners: Owner[]): SpokenWord[] {
    const words: SpokenWord[] = [];
    for (const match of text.matchAll(/\S+/g)) {
        const start = match.index;
        const length = match[0].length;
        // A word's source is its first letter or digit, so "(see" maps to the word, not the bracket.
        let source: Owner = null;
        for (let i = start; i < start + length; i += 1) {
            const owner = owners[i] ?? null;
            if (owner === null) continue;
            if (source === null) source = owner;
            if (/[\p{L}\p{N}]/u.test(text[i] ?? "")) {
                source = owner;
                break;
            }
        }
        words.push({ start, length, source });
    }
    return words;
}

/** The spoken word a character offset falls in, as the voice reports word ranges. */
export function wordAt(words: readonly SpokenWord[], offset: number): SpokenWord | null {
    let found: SpokenWord | null = null;
    for (const word of words) {
        if (word.start > offset) break;
        found = word;
    }
    if (found !== null && offset >= found.start + found.length + 1) {
        const next = words.find((word) => word.start >= offset);
        return next ?? found;
    }
    return found;
}
