import type { AlgorithmLine, Span } from "@readaloud/core/document";

/**
 * How deep each algorithm line is nested, from the bold keywords that open and close blocks
 * ("for ... do" to "end for", "repeat" to "until"). LaTeXML keeps the keywords but not the
 * indentation. When the openers and closers don't pair up, every line stays at the margin rather
 * than being indented wrongly.
 */

const OPENS = new Set([
    "for",
    "for each",
    "for all",
    "forall",
    "parallel for",
    "while",
    "if",
    "repeat",
    "loop",
    "function",
    "procedure",
]);
const MIDDLES = new Set(["else", "else if", "elseif", "otherwise"]);
const CLOSES = /^(?:end(?:\s?(?:for|while|if|loop|function|procedure))?|until)$/;

function keyword(span: Span | undefined): string | null {
    if (span?.kind !== "emphasis" || span.style !== "bold") return null;
    return span.text.trim().replace(/:$/, "").replace(/\s+/g, " ").toLowerCase();
}

function closesItself(spans: readonly Span[]): boolean {
    return spans.slice(1).some((span) => CLOSES.test(keyword(span) ?? ""));
}

export function algorithmLayout(lines: readonly Span[][]): AlgorithmLine[] {
    const depths: number[] = [];
    let depth = 0;
    let paired = true;
    for (const spans of lines) {
        const first = keyword(spans[0]) ?? "";
        if (CLOSES.test(first)) {
            depth -= 1;
            if (depth < 0) {
                paired = false;
                depth = 0;
            }
            depths.push(depth);
        } else if (MIDDLES.has(first)) {
            if (depth === 0) paired = false;
            depths.push(Math.max(0, depth - 1));
        } else {
            depths.push(depth);
            if (OPENS.has(first) && !closesItself(spans)) depth += 1;
        }
    }
    if (depth !== 0) paired = false;
    return lines.map((spans, i) => ({ depth: paired ? (depths[i] ?? 0) : 0, spans: [...spans] }));
}
