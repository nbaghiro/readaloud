import type { Document } from "./document.ts";
import { blockSentences, sentenceIndex } from "./reading-order.ts";
import { normalizeForSearch, shownText } from "./sentence-text.ts";

/**
 * A note keeps the sentence it was made on and the one before it in the same section, as the
 * design saves "sentence 9" with the sentence leading into it. Null for an unknown id.
 */
export function noteQuote(
    doc: Document,
    sentenceId: string,
): { sentenceIds: string[]; quote: string } | null {
    const index = sentenceIndex(doc);
    const target = index.get(sentenceId);
    if (target === undefined) return null;
    const section = doc.sections.find((candidate) => candidate.id === target.sectionId);
    const inSection = section
        ? [section.heading, ...section.blocks.flatMap((block) => blockSentences(block))]
        : [];
    const position = inSection.findIndex((sentence) => sentence.id === sentenceId);
    const before = position > 0 ? inSection[position - 1] : undefined;
    const sentences =
        before && before.role === "body" ? [before, target.sentence] : [target.sentence];
    return {
        sentenceIds: sentences.map((sentence) => sentence.id),
        quote: sentences.map((sentence) => shownText(sentence)).join(" "),
    };
}

/** The first body sentence whose shown text contains `phrase`, ignoring case. */
export function findSentenceId(doc: Document, phrase: string): string | null {
    const needle = normalizeForSearch(phrase);
    if (needle === "") return null;
    for (const entry of sentenceIndex(doc).values()) {
        if (entry.sentence.role !== "body") continue;
        if (normalizeForSearch(shownText(entry.sentence)).includes(needle)) return entry.sentenceId;
    }
    return null;
}
