import type { Document, Sentence } from "@readaloud/core/document";
import { DEFAULT_SKIPS, isSkipped } from "@readaloud/core/skip";
import { texToSpeech } from "@readaloud/core/tex-speech";

/**
 * Words read aloud with the default skips, for the library's "31 min". Citations, captions,
 * footnotes and the reference list are skipped; maths is counted in words.
 */

function count(text: string): number {
    return text.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function sentenceWords(sentence: Sentence): number {
    if (isSkipped(sentence, DEFAULT_SKIPS)) return 0;
    if (sentence.spoken !== undefined) return count(sentence.spoken);
    let words = 0;
    for (const span of sentence.spans) {
        if (span.kind === "math") words += count(span.spoken ?? texToSpeech(span.tex));
        else if (
            span.kind === "text" ||
            span.kind === "emphasis" ||
            span.kind === "code" ||
            span.kind === "link"
        ) {
            words += count(span.text);
        }
    }
    return words;
}

export function spokenWords(document: Document): number {
    let words = 0;
    for (const section of document.sections) {
        words += sentenceWords(section.heading);
        for (const block of section.blocks) {
            switch (block.type) {
                case "paragraph":
                    for (const s of block.sentences) words += sentenceWords(s);
                    break;
                case "heading":
                case "equation":
                    words += sentenceWords(block.sentence);
                    break;
                case "figure":
                    for (const s of block.caption) words += sentenceWords(s);
                    break;
                case "table":
                    words += sentenceWords(block.announcement);
                    for (const s of block.caption) words += sentenceWords(s);
                    break;
                case "algorithm":
                case "code":
                    words += sentenceWords(block.announcement);
                    break;
                case "list":
                    for (const item of block.items) for (const s of item) words += sentenceWords(s);
                    break;
            }
        }
    }
    return words;
}
