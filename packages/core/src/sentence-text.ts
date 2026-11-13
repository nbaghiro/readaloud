import type { Sentence } from "./document.ts";

/**
 * The sentence as shown, in plain text: for note quotes, search and titles. Maths is kept as its
 * TeX, citations as shown, footnote markers dropped.
 */
export function shownText(sentence: Pick<Sentence, "spans">): string {
    return sentence.spans
        .map((span) => {
            switch (span.kind) {
                case "math":
                    return span.tex;
                case "footnoteMark":
                    return "";
                default:
                    return span.text;
            }
        })
        .join("")
        .replace(/\s+/g, " ")
        .trim();
}

/** Lower-cases and folds whitespace, for matching a phrase against shown text. */
export function normalizeForSearch(text: string): string {
    return text.toLowerCase().replace(/\s+/g, " ").trim();
}
