import type { Block, Document, Section, Sentence, SentenceRef } from "./document.ts";
import type { SectionSelection, SkipSettings } from "./library-sync.ts";
import { selectedSections } from "./sections.ts";
import { isSkipped } from "./skip.ts";

/** The section id given to the reference list when it's read after the last selected section. */
export const REFERENCES_SECTION_ID = "R";

/** A sentence in reading order, with the sentence itself so callers don't look it up again. */
export type OrderedSentence = SentenceRef & { sentence: Sentence };

function footnoteIdsIn(sentences: readonly Sentence[]): string[] {
    const ids: string[] = [];
    for (const sentence of sentences) {
        for (const span of sentence.spans) {
            if (span.kind === "footnoteMark" && !ids.includes(span.footnoteId)) {
                ids.push(span.footnoteId);
            }
        }
    }
    return ids;
}

/** Every sentence a block shows, in the order it's read: announcements before captions. */
export function blockSentences(block: Block): Sentence[] {
    switch (block.type) {
        case "paragraph":
            return block.sentences;
        case "heading":
        case "equation":
            return [block.sentence];
        case "figure":
            return block.caption;
        case "table":
            return [block.announcement, ...block.caption];
        case "algorithm":
        case "code":
            return [block.announcement];
        case "list":
            return block.items.flat();
    }
}

function sectionOrder(
    doc: Document,
    section: Section,
    skips: SkipSettings,
    footnotesRead: Set<string>,
): OrderedSentence[] {
    const out: OrderedSentence[] = [];
    const push = (blockId: string, sentence: Sentence) => {
        if (!isSkipped(sentence, skips)) {
            out.push({ sectionId: section.id, blockId, sentenceId: sentence.id, sentence });
        }
    };
    push(section.heading.id, section.heading);
    for (const block of section.blocks) {
        const sentences = blockSentences(block);
        for (const sentence of sentences) push(block.id, sentence);
        if (skips.footnotes) continue;
        // A footnote is read once, after the first block that marks it.
        for (const footnoteId of footnoteIdsIn(sentences)) {
            if (footnotesRead.has(footnoteId)) continue;
            const footnote = doc.footnotes.find((candidate) => candidate.id === footnoteId);
            if (footnote === undefined) continue;
            footnotesRead.add(footnoteId);
            for (const sentence of footnote.sentences) push(block.id, sentence);
        }
    }
    return out;
}

/**
 * The sentences read aloud, in order, for the chosen sections and skips. Headings, equations and
 * announcements are always read. Footnotes follow the block that marks them, captions sit where
 * the figure is, and the reference list comes after the last selected section.
 */
export function readingOrder(
    doc: Document,
    selection: SectionSelection,
    skips: SkipSettings,
): OrderedSentence[] {
    const footnotesRead = new Set<string>();
    const out = selectedSections(doc, selection).flatMap((section) =>
        sectionOrder(doc, section, skips, footnotesRead),
    );
    if (!skips.references) {
        for (const reference of doc.references) {
            out.push({
                sectionId: REFERENCES_SECTION_ID,
                blockId: reference.id,
                sentenceId: reference.sentence.id,
                sentence: reference.sentence,
            });
        }
    }
    return out;
}

/** One section's sentences in reading order, as if it were the only one selected. */
export function sectionSentences(
    doc: Document,
    sectionId: string,
    skips: SkipSettings,
): OrderedSentence[] {
    if (sectionId === REFERENCES_SECTION_ID) {
        return readingOrder(doc, { [sectionId]: true }, { ...skips, references: false }).filter(
            (entry) => entry.sectionId === REFERENCES_SECTION_ID,
        );
    }
    const section = doc.sections.find((candidate) => candidate.id === sectionId);
    return section === undefined ? [] : sectionOrder(doc, section, skips, new Set());
}

/**
 * Where `at` sits in `order`. A sentence that's no longer read (its section was switched off or
 * its role is now skipped) resolves to the first read sentence of its block, then of its section,
 * and otherwise to the start.
 */
export function indexIn(order: readonly SentenceRef[], at: SentenceRef | null): number {
    if (order.length === 0) return -1;
    if (at === null) return 0;
    const exact = order.findIndex((entry) => entry.sentenceId === at.sentenceId);
    if (exact >= 0) return exact;
    const block = order.findIndex((entry) => entry.blockId === at.blockId);
    if (block >= 0) return block;
    const section = order.findIndex((entry) => entry.sectionId === at.sectionId);
    return section >= 0 ? section : 0;
}

/**
 * Where `at` sits in `order`, or the first read sentence after it in document order when it's no
 * longer read (its section was switched off, or its role is now skipped). Past the last read
 * sentence it's the start. -1 for an empty order.
 */
export function resolveAfter(
    doc: Document,
    order: readonly SentenceRef[],
    at: SentenceRef | null,
): number {
    if (order.length === 0) return -1;
    if (at === null) return 0;
    const exact = order.findIndex((entry) => entry.sentenceId === at.sentenceId);
    if (exact >= 0) return exact;
    const rank = new Map<string, number>();
    for (const id of sentenceIndex(doc).keys()) rank.set(id, rank.size);
    const target = rank.get(at.sentenceId);
    if (target === undefined) return indexIn(order, at);
    const after = order.findIndex((entry) => (rank.get(entry.sentenceId) ?? -1) >= target);
    return after >= 0 ? after : 0;
}

function toRef(entry: SentenceRef | undefined): SentenceRef | null {
    if (entry === undefined) return null;
    return { sectionId: entry.sectionId, blockId: entry.blockId, sentenceId: entry.sentenceId };
}

/** The sentence after `at`, or null at the end. */
export function nextSentence(
    order: readonly SentenceRef[],
    at: SentenceRef | null,
): SentenceRef | null {
    const index = indexIn(order, at);
    if (index < 0) return null;
    const exact = at !== null && order[index]?.sentenceId === at.sentenceId;
    return toRef(order[exact ? index + 1 : index]);
}

/** The sentence before `at`, or the first sentence when `at` is the first. */
export function previousSentence(
    order: readonly SentenceRef[],
    at: SentenceRef | null,
): SentenceRef | null {
    const index = indexIn(order, at);
    if (index < 0) return null;
    return toRef(order[Math.max(0, index - 1)]);
}

/** The first sentence of the section after `at`'s, or null in the last section. */
export function nextSection(
    order: readonly SentenceRef[],
    at: SentenceRef | null,
): SentenceRef | null {
    const index = indexIn(order, at);
    if (index < 0) return null;
    const current = order[index]?.sectionId;
    return toRef(order.slice(index).find((entry) => entry.sectionId !== current));
}

/**
 * The first sentence of the section before `at`'s. In the first section, its start. Players
 * usually restart the current section first; `sectionStart` gives that.
 */
export function previousSection(
    order: readonly SentenceRef[],
    at: SentenceRef | null,
): SentenceRef | null {
    const start = sectionStart(order, at);
    if (start === null) return null;
    const startIndex = indexIn(order, start);
    if (startIndex === 0) return start;
    return sectionStart(order, order[startIndex - 1] ?? null);
}

/** The first read sentence of `at`'s section. */
export function sectionStart(
    order: readonly SentenceRef[],
    at: SentenceRef | null,
): SentenceRef | null {
    const index = indexIn(order, at);
    if (index < 0) return null;
    const current = order[index]?.sectionId;
    return toRef(order.find((entry) => entry.sectionId === current));
}

/** Where a section starts: its heading sentence. */
export function firstSentenceOf(doc: Document, sectionId: string): SentenceRef | null {
    if (sectionId === REFERENCES_SECTION_ID) {
        const first = doc.references[0];
        return first === undefined
            ? null
            : { sectionId, blockId: first.id, sentenceId: first.sentence.id };
    }
    const section = doc.sections.find((candidate) => candidate.id === sectionId);
    if (section === undefined) return null;
    return { sectionId, blockId: section.heading.id, sentenceId: section.heading.id };
}

/** Every sentence in the document by id, including footnotes and references. */
export function sentenceIndex(doc: Document): Map<string, OrderedSentence> {
    const index = new Map<string, OrderedSentence>();
    const add = (sectionId: string, blockId: string, sentence: Sentence) =>
        index.set(sentence.id, { sectionId, blockId, sentenceId: sentence.id, sentence });
    for (const section of doc.sections) {
        add(section.id, section.heading.id, section.heading);
        for (const block of section.blocks) {
            for (const sentence of blockSentences(block)) add(section.id, block.id, sentence);
            for (const footnoteId of footnoteIdsIn(blockSentences(block))) {
                const footnote = doc.footnotes.find((candidate) => candidate.id === footnoteId);
                for (const sentence of footnote?.sentences ?? []) {
                    if (!index.has(sentence.id)) add(section.id, block.id, sentence);
                }
            }
        }
    }
    for (const reference of doc.references) {
        add(REFERENCES_SECTION_ID, reference.id, reference.sentence);
    }
    return index;
}
