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
