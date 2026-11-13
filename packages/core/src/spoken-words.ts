import type { Sentence } from "./document.ts";
import type { SkipSettings } from "./library-sync.ts";

function countWords(text: string): number {
    return text.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** Roughly how many words a TeX expression takes to say: about one per symbol or command. */
function texWords(tex: string): number {
    const tokens = tex
        .replace(/\\(left|right|,|;|!|quad|mathrm|mathbf|boldsymbol|displaystyle)\b/g, " ")
        .match(/\\[a-zA-Z]+|[a-zA-Z]|\d+(?:\.\d+)?|[=<>+\-^_/]/g);
    return Math.max(1, tokens?.length ?? 1);
}

/**
 * How many words a sentence takes to read aloud, for time estimates. It follows the speech rules
 * (citations read only while not skipped, footnote markers never) and estimates maths without
 * turning it into words.
 */
export function spokenWordCount(
    sentence: Pick<Sentence, "spans" | "spoken">,
    skips: SkipSettings,
): number {
    if (sentence.spoken !== undefined) return countWords(sentence.spoken);
    let words = 0;
    for (const span of sentence.spans) {
        switch (span.kind) {
            case "math":
                words += span.spoken === undefined ? texWords(span.tex) : countWords(span.spoken);
                break;
            case "citation":
                if (!skips.citations) words += countWords(span.spoken);
                break;
            case "footnoteMark":
                break;
            default:
                words += countWords(span.text);
        }
    }
    return words;
}
