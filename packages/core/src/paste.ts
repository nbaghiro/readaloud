import { DOCUMENT_MODEL_VERSION, type Block, type Document, type Section } from "./document.ts";

// Prose splitting kept here so paste has no dependency on the parser's splitter; a full stop
// doesn't end a sentence after an abbreviation, an initial, inside a number or after a list number.
const ABBREVIATIONS = new Set([
    "al",
    "e.g",
    "i.e",
    "etc",
    "cf",
    "vs",
    "fig",
    "figs",
    "eq",
    "eqs",
    "sec",
    "secs",
    "tab",
    "ref",
    "refs",
    "no",
    "vol",
    "pp",
    "ch",
    "approx",
    "resp",
    "dr",
    "mr",
    "mrs",
    "ms",
    "prof",
    "st",
    "jr",
    "sr",
    "thm",
    "lem",
    "def",
    "prop",
    "alg",
    "appx",
]);

function endsWithAbbreviation(text: string): boolean {
    const word = /([A-Za-z][A-Za-z.]*)\.$/.exec(text)?.[1];
    if (word === undefined) return false;
    if (/^[A-Z]$/.test(word)) return true;
    return ABBREVIATIONS.has(word.toLowerCase());
}

function splitSentences(text: string): string[] {
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean === "") return [];
    const out: string[] = [];
    let start = 0;
    const boundary = /[.!?]["'’”)\]]*(?=\s+["'‘“([]?[A-Z0-9])/g;
    for (let match = boundary.exec(clean); match !== null; match = boundary.exec(clean)) {
        const end = match.index + match[0].length;
        const candidate = clean.slice(start, end);
        if (match[0].startsWith(".")) {
            if (endsWithAbbreviation(clean.slice(start, match.index + 1))) continue;
            if (/^\s*\d{1,2}\.$/.test(candidate)) continue;
        }
        out.push(candidate.trim());
        start = end;
    }
    const rest = clean.slice(start).trim();
    if (rest !== "") out.push(rest);
    return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A line that reads as a heading: short, few words, no closing punctuation. */
function isHeading(text: string): boolean {
    const line = text.replace(/^#+\s*/, "").trim();
    return (
        line.length > 0 &&
        line.length <= 80 &&
        !line.includes("\n") &&
        line.split(/\s+/).length <= 10 &&
        !/[.!?,;:]$/.test(line)
    );
}

function headingText(text: string): string {
    return text.replace(/^#+\s*/, "").trim();
}

/** "Pasted text, 13 Nov", in the phone's local time. */
export function pastedTitle(now: number): string {
    const date = new Date(now);
    return `Pasted text, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/**
 * Pasted text as a document. Blank lines separate paragraphs; a short line on its own starts a
 * section. A first short line becomes the title unless one is given.
 */
export function documentFromText(
    text: string,
    options: { id: string; title?: string | null; now?: number },
): Document {
    const chunks = text
        .replace(/\r\n?/g, "\n")
        .split(/\n\s*\n/)
        .map((chunk) => chunk.trim())
        .filter((chunk) => chunk !== "");
    let title = options.title?.trim() || null;
    if (title === null && chunks.length > 1 && chunks[0] !== undefined && isHeading(chunks[0])) {
        title = headingText(chunks.shift() ?? "");
    }
    title ??= pastedTitle(options.now ?? Date.now());

    const sections: Section[] = [];
    const startSection = (heading: string | null) => {
        // Two headings in a row: the second names the section instead of leaving one empty.
        if (sections.at(-1)?.blocks.length === 0) sections.pop();
        const n = sections.length + 1;
        const id = `S${n}`;
        const name = heading ?? (n === 1 ? "Text" : `Part ${n}`);
        sections.push({
            id,
            kind: "body",
            number: String(n),
            title: name,
            short: String(n),
            heading: { id: `${id}.H`, role: "heading", spans: [{ kind: "text", text: name }] },
            blocks: [],
        });
    };
    for (const chunk of chunks) {
        if (isHeading(chunk) && chunks.length > 1) {
            startSection(headingText(chunk));
            continue;
        }
        if (sections.length === 0) startSection(null);
        const section = sections[sections.length - 1] as Section;
        const blockId = `${section.id}.B${section.blocks.length + 1}`;
        const block: Block = {
            type: "paragraph",
            id: blockId,
            sentences: splitSentences(chunk).map((sentence, index) => ({
                id: `${blockId}.${index + 1}`,
                role: "body",
                spans: [{ kind: "text", text: sentence }],
            })),
        };
        section.blocks.push(block);
    }
    if (sections.length === 0) startSection(null);

    return {
        id: options.id,
        modelVersion: DOCUMENT_MODEL_VERSION,
        title,
        shortTitle: title.length > 40 ? `${title.slice(0, 39).trimEnd()}…` : title,
        authors: [],
        byline: "Pasted text",
        published: null,
        abstract: null,
        source: { kind: "paste" },
        pageCount: null,
        cover: null,
        sections,
        footnotes: [],
        references: [],
    };
}
