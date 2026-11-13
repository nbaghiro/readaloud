import type { Sentence, SentenceRole } from "./document.ts";
import type { SkipSettings } from "./library-sync.ts";

/** The five switches in the design, all on: skip citations, footnotes, references, captions, headers. */
export const DEFAULT_SKIPS: SkipSettings = {
    citations: true,
    footnotes: true,
    references: true,
    captions: true,
    headers: true,
};

const ROLE_SWITCH: Partial<Record<SentenceRole, keyof SkipSettings>> = {
    caption: "captions",
    footnote: "footnotes",
    reference: "references",
    pageHeader: "headers",
};

/** True when the sentence's role is switched off. Body, heading sentences are never skipped. */
export function isSkipped(sentence: Pick<Sentence, "role">, skips: SkipSettings): boolean {
    const key = ROLE_SWITCH[sentence.role];
    return key === undefined ? false : skips[key];
}

/**
 * Default skips from the onboarding topics. Papers and textbooks skip everything. Articles,
 * newsletters, specs and books have few citations or references worth skipping, but captions and
 * running headers are still noise, and footnotes in books are often part of the text.
 */
export function skipsForTopics(topics: readonly string[]): SkipSettings {
    if (topics.length === 0 || topics.includes("papers") || topics.includes("text")) {
        return { ...DEFAULT_SKIPS };
    }
    return {
        citations: topics.includes("work"),
        footnotes: !topics.includes("books"),
        references: true,
        captions: true,
        headers: true,
    };
}
