import type { Document, Sentence, Span } from "@readaloud/core/document";
import type { DemoAccount } from "./demo-manifest.ts";

/**
 * Checks that what the manifest asks of each paper exists in the parsed document: every note's
 * `nearText` in some sentence, every switched-off section by title. A parser change that drops
 * them shows up here instead of as a demo account missing its notes.
 */

function shown(spans: readonly Span[]): string {
    return spans
        .map((span) =>
            span.kind === "math" ? span.tex : span.kind === "footnoteMark" ? "" : span.text,
        )
        .join("")
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function* sentences(document: Document): Generator<Sentence> {
    for (const section of document.sections) {
        for (const block of section.blocks) {
            if (block.type === "paragraph") yield* block.sentences;
            if (block.type === "list") for (const item of block.items) yield* item;
        }
    }
}

/** The first body sentence whose shown text contains `text`, ignoring case. */
export function sentenceNear(document: Document, text: string): Sentence | null {
    const wanted = text.toLowerCase();
    for (const sentence of sentences(document)) {
        if (shown(sentence.spans).includes(wanted)) return sentence;
    }
    return null;
}

export async function checkManifest(
    accounts: readonly DemoAccount[],
    load: (arxivId: string) => Promise<Document | null>,
): Promise<string[]> {
    const problems: string[] = [];
    for (const account of accounts) {
        for (const paper of account.papers) {
            const document = await load(paper.arxivId);
            if (document === null) {
                problems.push(`${account.key}: ${paper.arxivId} wasn't built`);
                continue;
            }
            for (const note of paper.notes ?? []) {
                if (sentenceNear(document, note.nearText) === null) {
                    problems.push(
                        `${account.key}: no sentence in ${paper.arxivId} contains "${note.nearText}"`,
                    );
                }
            }
            for (const title of paper.sectionsOff ?? []) {
                const found = document.sections.some(
                    (s) => s.title.toLowerCase() === title.toLowerCase(),
                );
                if (!found)
                    problems.push(`${account.key}: ${paper.arxivId} has no section "${title}"`);
            }
        }
    }
    return problems;
}
