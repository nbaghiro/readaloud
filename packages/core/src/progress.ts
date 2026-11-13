import type { Document, SentenceRef } from "./document.ts";
import type { SectionSelection, SkipSettings } from "./library-sync.ts";
import { indexIn, readingOrder, type OrderedSentence } from "./reading-order.ts";
import { spokenWordCount } from "./spoken-words.ts";
import { durationMs, WORDS_PER_MINUTE } from "./timing.ts";

/**
 * The reading order with word counts, built once per document, selection and skips, so progress
 * and time left can be read on every word without walking the document again.
 */
export type Timeline = {
    entries: (OrderedSentence & { words: number; wordsBefore: number })[];
    totalWords: number;
};

export function timeline(
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
): Timeline {
    let running = 0;
    const entries = readingOrder(doc, selection, skips).map((entry) => {
        const words = spokenWordCount(entry.sentence, skips);
        const item = { ...entry, words, wordsBefore: running };
        running += words;
        return item;
    });
    return { entries, totalWords: running };
}

/** Words read before `at` starts. */
export function wordsBefore(line: Timeline, at: SentenceRef | null): number {
    const index = indexIn(line.entries, at);
    return index < 0 ? 0 : (line.entries[index]?.wordsBefore ?? 0);
}

/** Share of the words before `at`, 0 to 1. */
export function progressFraction(line: Timeline, at: SentenceRef | null): number {
    if (line.totalWords === 0) return 0;
    return wordsBefore(line, at) / line.totalWords;
}

/** The sentence a share of the way through, for progress stored as a fraction. */
export function sentenceAtFraction(line: Timeline, fraction: number): SentenceRef | null {
    if (line.entries.length === 0) return null;
    const target = Math.min(1, Math.max(0, fraction)) * line.totalWords;
    const entry =
        line.entries.findLast((candidate) => candidate.wordsBefore <= target) ?? line.entries[0];
    if (entry === undefined) return null;
    return { sectionId: entry.sectionId, blockId: entry.blockId, sentenceId: entry.sentenceId };
}

/** Words read aloud in one section. */
export function sectionWords(line: Timeline, sectionId: string): number {
    return line.entries
        .filter((entry) => entry.sectionId === sectionId)
        .reduce((sum, entry) => sum + entry.words, 0);
}

/** "sentence 9 of 23": the position of `at` within its section, counting from 1. */
export function sentenceNumber(
    line: Timeline,
    at: SentenceRef | null,
): { index: number; count: number } | null {
    const position = indexIn(line.entries, at);
    const current = line.entries[position];
    if (current === undefined) return null;
    const section = line.entries.filter((entry) => entry.sectionId === current.sectionId);
    return { index: section.indexOf(current) + 1, count: section.length };
}

export type TimeLeft = {
    /** From the start of `at` to the end of the reading order. */
    totalMs: number;
    /** From the start of `at` to the end of its section. */
    sectionMs: number;
};

/** Time left from `at` at a speed and speaking rate. `intoSentence` is the share already heard. */
export function timeLeft(
    line: Timeline,
    at: SentenceRef | null,
    speed: number,
    wpm: number = WORDS_PER_MINUTE,
    intoSentence = 0,
): TimeLeft {
    const index = indexIn(line.entries, at);
    const current = line.entries[index];
    if (current === undefined) return { totalMs: 0, sectionMs: 0 };
    const heard = current.wordsBefore + current.words * Math.min(1, Math.max(0, intoSentence));
    const last = line.entries.findLast((entry) => entry.sectionId === current.sectionId) ?? current;
    const sectionEnd = last.wordsBefore + last.words;
    return {
        totalMs: durationMs(line.totalWords - heard, speed, wpm),
        sectionMs: durationMs(Math.max(0, sectionEnd - heard), speed, wpm),
    };
}

/** Words read aloud for the whole document with these settings: the library's "31 min". */
export function documentWords(
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
): number {
    return timeline(doc, selection, skips).totalWords;
}
