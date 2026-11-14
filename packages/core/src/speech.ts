import type { Sentence } from "./document.ts";
import type { SkipSettings } from "./library-sync.ts";
import { texToSpeech } from "./tex-speech.ts";

/** Raised whenever the spoken text for the same document and settings could change. */
export const SPEECH_VERSION = 1;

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
 * read as their `spoken` text otherwise. Footnote markers are never read.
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
                if (!skips.citations) add(` ${span.spoken} `, () => ({ span: index, word: 0 }));
                break;
            case "footnoteMark":
                break;
            default: {
                const counts = wordCounts(span.text);
                add(span.text, (offset) => ({ span: index, word: counts[offset] ?? 0 }));
            }
        }
    });
    const { text, kept } = tidy(raw, owners);
    return { text, words: wordsOf(text, kept) };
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
