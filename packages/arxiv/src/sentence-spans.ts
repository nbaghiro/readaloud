import type { Sentence, SentenceRole, Span } from "@readaloud/core/document";
import { sentenceRanges } from "@readaloud/core/sentences";
import { tidySpans } from "./inline.ts";

/**
 * Splits a paragraph's spans into sentences. Boundaries come from the plain text with each maths
 * span standing in as a letter and each citation as "[1]"; text spans are cut at the boundaries,
 * and maths, citations and footnote markers stay whole in the sentence they start in.
 */

function standIn(span: Span): string {
    switch (span.kind) {
        case "math":
            return "x";
        case "citation":
            return "[1]";
        case "footnoteMark":
            return "";
        default:
            return span.text;
    }
}

export function sentencesFromSpans(
    spans: readonly Span[],
    role: SentenceRole,
    idFor: (index: number) => string,
): Sentence[] {
    const plain = spans.map(standIn).join("");
    const ranges = sentenceRanges(plain);
    if (ranges.length === 0) return [];
    const cuts = ranges.slice(1).map((range) => range.start);
    const groups: Span[][] = ranges.map(() => []);
    const sentenceAt = (offset: number): number => {
        let index = 0;
        while (index < cuts.length && offset >= (cuts[index] ?? Infinity)) index += 1;
        return index;
    };
    let offset = 0;
    for (const span of spans) {
        const text = standIn(span);
        if (span.kind === "text" || span.kind === "emphasis" || span.kind === "code") {
            let start = 0;
            while (start < text.length) {
                const index = sentenceAt(offset + start);
                const cut = cuts[index];
                const end = cut === undefined ? text.length : Math.min(text.length, cut - offset);
                groups[index]?.push({ ...span, text: text.slice(start, end) });
                start = end;
            }
        } else {
            groups[sentenceAt(offset)]?.push(span);
        }
        offset += text.length;
    }
    return groups
        .map((group) => tidySpans(group))
        .filter((group) =>
            group.some(
                (span) =>
                    span.kind === "math" ||
                    span.kind === "citation" ||
                    ("text" in span && /[\p{L}\p{N}]/u.test(span.text)),
            ),
        )
        .map((group, index) => ({ id: idFor(index), role, spans: group }));
}
