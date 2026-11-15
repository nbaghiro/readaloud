import {
    type ArxivLicense,
    type Author,
    type Block,
    DOCUMENT_MODEL_VERSION,
    type Document,
    type Footnote,
    type ImageRef,
    type Reference,
    type Section,
    type SectionKind,
    type Sentence,
    type Span,
} from "@readaloud/core/document";
import { texToSpeech } from "@readaloud/core/tex-speech";
import { type ChildNode, isTag } from "domhandler";
import { DomUtils } from "htmlparser2";
import { algorithmLayout } from "./algorithm-layout.ts";
import { bylineFor, shortTitleFor } from "./byline.ts";
import {
    type Element,
    byClass,
    classes,
    collapse,
    elementChildren,
    findAll,
    findFirst,
    hasClass,
    parseHtml,
    textContent,
} from "./dom.ts";
import { type InlineContext, inlineSpans, plainText, tidySpans } from "./inline.ts";
import { mathTex, mathText } from "./math.ts";
import type { ArxivMetadata } from "./metadata.ts";
import { sentencesFromSpans } from "./sentence-spans.ts";

/**
 * arXiv's HTML (LaTeXML, from arxiv.org/html or ar5iv) into the core document model. Top-level
 * sections become sections; subsections, paragraphs with run-in titles, equations, figures,
 * tables, algorithms, listings and lists become blocks; the bibliography becomes the reference
 * list and footnotes are gathered in order.
 */

export type ParseOptions = {
    id: string;
    arxivId: string;
    version: string | null;
    /** The page the HTML came from; relative image links resolve against it. */
    htmlUrl: string;
    license?: ArxivLicense;
    /** From arXiv's API. Wins over what the HTML says about title, authors and abstract. */
    metadata?: ArxivMetadata | null;
};

/** An image file, or an inline SVG drawing (TikZ, pgfplots) as its markup with `url` empty. */
export type FigureImage = { url: string; width: number; height: number; svg?: string };

export type ParsedPaper = {
    document: Document;
    /** Every image in each figure, so the demo build can download and combine panels. */
    figureImages: { blockId: string; images: FigureImage[] }[];
    /** Words of body text, for telling a real paper from an empty or PDF-only page. */
    words: number;
};

type SectionDraft = {
    /** The id given while parsing; sections are renumbered once empty ones are dropped. */
    key: string;
    kind: SectionKind;
    number: string;
    titleSpans: Span[];
    blocks: Block[];
};

const NUMBER_WORDS = [
    "no",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
];

function countWord(n: number, singular: string, plural = `${singular}s`): string {
    const word = n <= 10 ? (NUMBER_WORDS[n] ?? String(n)) : String(n);
    return `${word} ${n === 1 ? singular : plural}`;
}

function countWords(text: string): number {
    return text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
}

/** Heading text in words, maths included, for a heading's spoken text. */
function spokenTitle(spans: readonly Span[]): string {
    return collapse(
        spans
            .map((span) => {
                if (span.kind === "math") return texToSpeech(span.tex);
                if (span.kind === "footnoteMark") return "";
                if (span.kind === "citation") return "";
                return span.text;
            })
            .join(""),
    );
}

function withStop(text: string): string {
    return /[.?!]$/.test(text) ? text : `${text}.`;
}

function headingSpoken(prefix: string, number: string, spans: readonly Span[]): string {
    const title = spokenTitle(spans);
    if (number === "") return withStop(title);
    if (title === "") return withStop(`${prefix} ${number}`.trim());
    return withStop(`${prefix} ${number}, ${title}`.trim());
}

/** "1 ", "1. ", "Appendix A " to "1", "1", "A". */
function tagNumber(tag: string): string {
    return collapse(tag)
        .replace(/^(?:appendix|section|chapter|part)\s*/i, "")
        .replace(/[.:]$/, "")
        .trim();
}

function isDecoration(element: Element): boolean {
    return (
        hasClass(element, "ltx_tag") ||
        hasClass(element, "ltx_note") ||
        hasClass(element, "ltx_ERROR")
    );
}

export function resolveUrl(src: string, pageUrl: string): string {
    if (/^https?:\/\//.test(src)) return src;
    if (src.startsWith("//")) return `https:${src}`;
    const origin = /^https?:\/\/[^/]+/.exec(pageUrl)?.[0] ?? "https://arxiv.org";
    if (src.startsWith("/")) return origin + src;
    const directory = pageUrl.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
    return directory + src;
}

class PaperParser {
    private readonly options: ParseOptions;
    private readonly referenceIds = new Map<string, string>();
    private readonly footnotes: Footnote[] = [];
    private readonly references: Reference[] = [];
    private readonly drafts: SectionDraft[] = [];
    private readonly figureImages: { blockId: string; images: FigureImage[] }[] = [];
    private current: SectionDraft | null = null;
    /** The id the next block takes instead of the next number, for a figure's panels. */
    private pinnedId: string | null = null;
    private prefix: Span[] = [];
    private afterReferences = false;
    private hasAbstract = false;
    private plainReferences = false;
    private readonly pending: Element[] = [];
    private footnoteSeen = new Map<string, string>();

    constructor(options: ParseOptions) {
        this.options = options;
    }

    private context(): InlineContext {
        return {
            referenceIds: this.referenceIds,
            addFootnote: (mark, content) => this.addFootnote(mark, content),
        };
    }

    private addFootnote(mark: string, content: ChildNode[]): string {
        const key = `${mark}:${collapse(content.map((c) => textContent(c)).join(""))}`;
        const seen = this.footnoteSeen.get(key);
        if (seen !== undefined) return seen;
        const id = `F${this.footnotes.length + 1}`;
        this.footnoteSeen.set(key, id);
        const footnote: Footnote = { id, mark, sentences: [] };
        this.footnotes.push(footnote);
        const spans = inlineSpans(content, this.context());
        footnote.sentences = sentencesFromSpans(spans, "footnote", (k) => `${id}.${k + 1}`);
        return id;
    }

    parse(html: string): ParsedPaper {
        const roots = parseHtml(html);
        const article = findFirst(
            roots,
            (e) => e.name === "article" && hasClass(e, "ltx_document"),
        );
        if (article === null) {
            throw new Error("No LaTeXML article in the page.");
        }
        this.collectReferenceIds(article);
        this.hasAbstract = findFirst(article.children, byClass("ltx_abstract")) !== null;
        this.walkTop(article.children);
        return this.finish(article);
    }

    private collectReferenceIds(article: Element): void {
        const items = findAll(article.children, byClass("ltx_bibitem"));
        items.forEach((item, index) => {
            const id = item.attribs["id"];
            if (id !== undefined) this.referenceIds.set(id, `R${index + 1}`);
        });
    }

    private startSection(kind: SectionKind, number: string, titleSpans: Span[]): void {
        this.current = { key: `S${this.drafts.length + 1}`, kind, number, titleSpans, blocks: [] };
        this.drafts.push(this.current);
    }

    private ensureSection(): SectionDraft {
        if (this.current === null) this.startSection("body", "", []);
        return this.current as SectionDraft;
    }

    private walkTop(nodes: readonly ChildNode[]): void {
        for (const node of nodes) {
            if (!isTag(node)) continue;
            const names = classes(node);
            if (
                node.name === "h1" ||
                node.name === "nav" ||
                names.some((n) =>
                    [
                        "ltx_authors",
                        "ltx_dates",
                        "ltx_keywords",
                        "ltx_classification",
                        "ltx_pagination",
                        "ltx_TOC",
                    ].includes(n),
                )
            ) {
                continue;
            }
            if (names.includes("ltx_abstract")) {
                this.startSection("abstract", "", [{ kind: "text", text: "Abstract" }]);
                this.walkBlocks(node.children.filter((c) => !(isTag(c) && c.name.match(/^h\d$/))));
                this.current = null;
                continue;
            }
            if (names.includes("ltx_bibliography")) {
                this.parseBibliography(node);
                this.afterReferences = true;
                this.current = null;
                continue;
            }
            if (
                node.name === "section" &&
                names.some((n) =>
                    [
                        "ltx_section",
                        "ltx_appendix",
                        "ltx_chapter",
                        "ltx_part",
                        "ltx_acknowledgements",
                    ].includes(n),
                )
            ) {
                this.topSection(node, names);
                continue;
            }
            if (node.name === "section" && names.includes("ltx_appendix")) {
                this.topSection(node, names);
                continue;
            }
            // Notes above the abstract (permissions, "equal contribution") aren't part of the text.
            if (this.drafts.length === 0 && this.hasAbstract) continue;
            this.loose(node);
        }
        if (this.pending.length > 0) {
            const last = this.drafts[this.drafts.length - 1];
            if (last === undefined || last.kind === "abstract") this.startSection("body", "", []);
            else this.current = last;
            this.walkBlocks(this.pending.splice(0));
        }
    }

    /**
     * Content outside any section: inside the current one if there is one, at the start of the next
     * section when it comes between the abstract and section 1, and in an "Appendix" section of
     * its own after the references.
     */
    private loose(node: Element): void {
        if (this.current !== null) {
            this.walkBlocks([node]);
            return;
        }
        if (this.afterReferences) {
            this.startSection("appendix", "", [{ kind: "text", text: "Appendix" }]);
            this.walkBlocks([node]);
            return;
        }
        const last = this.drafts[this.drafts.length - 1];
        if (last !== undefined && last.kind !== "abstract") {
            this.current = last;
            this.walkBlocks([node]);
            this.current = null;
            return;
        }
        this.pending.push(node);
    }

    private topSection(node: Element, names: string[]): void {
        const heading = elementChildren(node).find((e) => /^h\d$/.test(e.name));
        const tag = heading === undefined ? null : findFirst(heading.children, byClass("ltx_tag"));
        const number = tag === null ? "" : tagNumber(textContent(tag));
        const titleSpans =
            heading === undefined ? [] : inlineSpans(heading.children, this.context());
        const title = plainText(titleSpans);
        if (
            /^(references|bibliography|literature cited)$/i.test(title) &&
            this.referenceIds.size === 0
        ) {
            this.parsePlainReferences(node);
            this.afterReferences = true;
            this.current = null;
            return;
        }
        let kind: SectionKind = "body";
        if (names.includes("ltx_appendix") || this.afterReferences) kind = "appendix";
        if (/^acknowledge?ments?\b/i.test(title) || names.includes("ltx_acknowledgements")) {
            kind = "acknowledgements";
        }
        if (/^abstract$/i.test(title) && !this.drafts.some((d) => d.kind === "abstract"))
            kind = "abstract";
        this.startSection(kind, kind === "abstract" ? "" : number, titleSpans);
        this.walkBlocks(this.pending.splice(0));
        this.walkBlocks(node.children.filter((c) => c !== heading));
        this.current = null;
    }

    private blockId(): string {
        const pinned = this.pinnedId;
        if (pinned !== null) {
            this.pinnedId = null;
            return pinned;
        }
        const section = this.ensureSection();
        // A panel's extra blocks end in a letter and don't move the numbers after them.
        const numbered = section.blocks.filter((block) => /\d$/.test(block.id)).length;
        return `${section.key}.B${numbered + 1}`;
    }

    private push(block: Block): void {
        this.ensureSection().blocks.push(block);
    }

    private walkBlocks(nodes: readonly ChildNode[]): void {
        for (const node of nodes) {
            if (!isTag(node)) continue;
            this.block(node);
        }
    }

    private block(node: Element): void {
        const names = classes(node);
        if (names.includes("ltx_ERROR") || names.includes("ltx_pagination") || node.name === "nav")
            return;
        if (node.name === "section") {
            const heading = elementChildren(node).find((e) => /^h\d$/.test(e.name));
            if (heading !== undefined)
                this.heading(heading, names.includes("ltx_subsection") ? 2 : 3);
            this.walkBlocks(node.children.filter((c) => c !== heading));
            return;
        }
        if (node.name === "p") {
            this.paragraph(node.children);
            return;
        }
        if (node.name === "table") {
            if (names.some((n) => n.startsWith("ltx_eqn") || n.startsWith("ltx_equation"))) {
                this.equations(node);
            } else if (names.includes("ltx_tabular")) {
                this.table(node, null, []);
            }
            return;
        }
        if (node.name === "figure") {
            this.figure(node);
            return;
        }
        if (names.includes("ltx_listing")) {
            this.code(node, null);
            return;
        }
        if (node.name === "ul" || node.name === "ol" || node.name === "dl") {
            this.list(node);
            return;
        }
        if (names.includes("ltx_theorem") || names.includes("ltx_proof")) {
            const title = elementChildren(node).find((e) => /^h\d$/.test(e.name));
            if (title !== undefined) {
                const text = collapse(textContent(title, (e) => hasClass(e, "ltx_note")));
                if (text !== "") {
                    const style = names.includes("ltx_proof") ? "italic" : "bold";
                    this.prefix = [
                        { kind: "emphasis", text, style },
                        { kind: "text", text: " " },
                    ];
                }
            }
            this.walkBlocks(node.children.filter((c) => c !== title));
            this.prefix = [];
            return;
        }
        if (node.name === "math") {
            const { tex } = mathTex(node);
            if (tex !== "") this.equation(tex, null);
            return;
        }
        if (/^h\d$/.test(node.name)) {
            this.heading(node, 3);
            return;
        }
        if (node.name === "img" || node.name === "object") return;
        this.walkBlocks(node.children);
    }

    private heading(heading: Element, level: 2 | 3): void {
        const tag = findFirst(heading.children, byClass("ltx_tag"));
        const number = tag === null ? "" : tagNumber(textContent(tag));
        const spans = inlineSpans(heading.children, this.context()).map((span) =>
            span.kind === "text" ? { ...span, text: span.text.replace(/[.:]\s*$/, "") } : span,
        );
        const cleaned = tidySpans(spans);
        if (cleaned.length === 0 && number === "") return;
        const id = this.blockId();
        this.push({
            type: "heading",
            id,
            level,
            number,
            sentence: {
                id: `${id}.1`,
                role: "heading",
                spans: cleaned,
                spoken: headingSpoken(/^[A-Z]?\d/.test(number) ? "Section" : "", number, cleaned),
            },
        });
    }

    private paragraph(nodes: readonly ChildNode[]): void {
        const spans = inlineSpans(nodes, this.context());
        const withPrefix = this.prefix.length > 0 ? tidySpans([...this.prefix, ...spans]) : spans;
        if (withPrefix.length === 0) return;
        this.prefix = [];
        const id = this.blockId();
        const sentences = sentencesFromSpans(withPrefix, "body", (k) => `${id}.${k + 1}`);
        if (sentences.length > 0) this.push({ type: "paragraph", id, sentences });
    }

    private equation(tex: string, number: string | null): void {
        const section = this.ensureSection();
        const previous = section.blocks[section.blocks.length - 1];
        if (
            previous?.type === "equation" &&
            previous.number === null &&
            (CONTINUATION.test(tex) || !balanced(previous.tex))
        ) {
            // A derivation typeset as separate displays still reads as one equation.
            section.blocks.pop();
            this.equation(`${previous.tex} ${tex}`, number);
            return;
        }
        const id = this.blockId();
        this.push({
            type: "equation",
            id,
            tex,
            number,
            sentence: {
                id: `${id}.1`,
                role: "body",
                spans: [{ kind: "math", tex }],
                spoken: texToSpeech(tex, { number }),
            },
        });
    }

    private equations(table: Element): void {
        const rows = findAll(table.children, (e) => e.name === "tr" && hasClass(e, "ltx_eqn_row"));
        const groupNumber = (() => {
            const tags = findAll(table.children, byClass("ltx_tag_equation"));
            return tags.length === 1 && tags[0] !== undefined
                ? collapse(textContent(tags[0]))
                : null;
        })();
        const drafts: { tex: string; number: string | null }[] = [];
        for (const row of rows.length > 0 ? rows : [table]) {
            const maths = findAll(row.children, (e) => e.name === "math");
            const tex = maths
                .map((m) => mathTex(m).tex)
                .filter((t) => t !== "")
                .join(" ");
            if (tex === "") continue;
            const tag = findFirst(row.children, byClass("ltx_tag_equation"));
            drafts.push({ tex, number: tag === null ? null : collapse(textContent(tag)) });
        }
        // Rows that continue the one before ("= ..." or an open bracket) read as one equation.
        const units: { tex: string; number: string | null }[] = [];
        for (const draft of drafts) {
            const last = units[units.length - 1];
            const continues =
                last !== undefined &&
                last.number === null &&
                (CONTINUATION.test(draft.tex) || !balanced(last.tex));
            if (continues) {
                last.tex = `${last.tex} ${draft.tex}`;
                last.number = draft.number;
            } else {
                units.push({ ...draft });
            }
        }
        const numbered = units.filter((u) => u.number !== null).length;
        const lastUnit = units[units.length - 1];
        if (numbered === 0 && groupNumber !== null && lastUnit !== undefined)
            lastUnit.number = groupNumber;
        for (const unit of units) this.equation(unit.tex, unit.number);
    }

    private caption(figure: Element): { label: string; spans: Span[] } {
        const caption = elementChildren(figure).find((e) => e.name === "figcaption");
        if (caption === undefined) return { label: "", spans: [] };
        const tag = findFirst(caption.children, (e) => hasClass(e, "ltx_tag"));
        const label =
            tag === null
                ? ""
                : collapse(textContent(tag))
                      .replace(/[:.|]\s*$/, "")
                      .trim();
        return { label, spans: inlineSpans(caption.children, this.context()) };
    }

    private captionSentences(id: string, spans: Span[]): Sentence[] {
        return sentencesFromSpans(spans, "caption", (k) => `${id}.C${k + 1}`);
    }

    private images(figure: Element): FigureImage[] {
        const found = findAll(
            figure.children,
            (e) =>
                e.name === "img" ||
                e.name === "object" ||
                e.name === "figcaption" ||
                (e.name === "svg" && hasClass(e, "ltx_picture")),
        );
        return found
            .filter((e) => e.name !== "figcaption")
            .map((e): FigureImage | null => {
                const width = Number.parseFloat(e.attribs["width"] ?? "0") || 0;
                const height = Number.parseFloat(e.attribs["height"] ?? "0") || 0;
                if (e.name === "svg") {
                    const svg = DomUtils.getOuterHTML(e, { xmlMode: true });
                    return { url: "", width, height, svg };
                }
                const src = e.name === "img" ? e.attribs["src"] : e.attribs["data"];
                if (src === undefined || src.startsWith("data:")) return null;
                return { url: resolveUrl(src, this.options.htmlUrl), width, height };
            })
            .filter((image): image is FigureImage => image !== null);
    }

    private figure(figure: Element): void {
        const names = classes(figure);
        const { label, spans } = this.caption(figure);
        const isAlgorithm = names.includes("ltx_float_algorithm") || /^algorithm/i.test(label);
        if (isAlgorithm) {
            this.algorithm(figure, label, spans);
            return;
        }
        const listing = findFirst(figure.children, byClass("ltx_listing"));
        if (listing !== null && (names.includes("ltx_float") || /^listing/i.test(label))) {
            this.code(listing, label === "" ? null : label);
            return;
        }
        const tabulars = findAll(figure.children, byClass("ltx_tabular"));
        const images = this.images(figure);
        const isTable = names.includes("ltx_table") || /^table/i.test(label);
        if (tabulars.length > 0 && (isTable || images.length === 0)) {
            this.table(tabulars, label, spans);
            return;
        }
        if (label === "" && spans.length === 0 && images.length > 0) {
            const panels = findAll(
                figure.children,
                (e) =>
                    e.name === "figure" && elementChildren(e).some((c) => c.name === "figcaption"),
            );
            if (panels.length > 0) {
                this.panels(panels);
                return;
            }
        }
        if (images.length === 0 && spans.length === 0) {
            // A wrapper of panels that each carry their own caption.
            this.walkBlocks(figure.children.filter((c) => !(isTag(c) && c.name === "figcaption")));
            return;
        }
        const id = this.blockId();
        const first = images.find((i) => i.url !== "");
        const image: ImageRef | null =
            first === undefined
                ? null
                : { uri: first.url, width: first.width, height: first.height };
        const block: Block = {
            type: "figure",
            id,
            label,
            image,
            caption: this.captionSentences(id, spans),
        };
        this.push(block);
        if (images.length > 0) this.figureImages.push({ blockId: id, images });
    }

    /**
     * Figures set side by side in one float, each with its own caption ("Figure 1", "Figure 2").
     * The first takes the float's id and the rest add a letter (S1.B3, S1.B3b), so the blocks
     * after them keep their ids.
     */
    private panels(panels: Element[]): void {
        const base = this.blockId();
        let next = 0;
        for (const panel of panels) {
            const before = this.ensureSection().blocks.length;
            this.pinnedId = next === 0 ? base : `${base}${String.fromCharCode(97 + next)}`;
            this.figure(panel);
            this.pinnedId = null;
            if (this.ensureSection().blocks.length > before) next += 1;
        }
    }

    private table(tables: Element | Element[], label: string | null, captionSpans: Span[]): void {
        const list = Array.isArray(tables) ? tables : [tables];
        const rows: Span[][][] = [];
        for (const table of list) {
            for (const tr of findAll(
                table.children,
                (e) => e.name === "tr" || hasClass(e, "ltx_tr"),
            )) {
                const cells = elementChildren(tr)
                    .filter((c) => c.name === "td" || c.name === "th" || hasClass(c, "ltx_td"))
                    .map((cell) => inlineSpans(cell.children, this.context()));
                if (cells.some((c) => c.length > 0)) rows.push(cells);
            }
        }
        if (rows.length === 0) return;
        const id = this.blockId();
        const columns = Math.max(...rows.map((r) => r.length));
        const name = label === null || label === "" ? "A table" : label;
        this.push({
            type: "table",
            id,
            label: label ?? "",
            rows,
            caption: this.captionSentences(id, captionSpans),
            announcement: {
                id: `${id}.1`,
                role: "body",
                spans: [{ kind: "text", text: label === null || label === "" ? "Table" : label }],
                spoken: `${name}, with ${countWord(columns, "column")} and ${countWord(rows.length, "row")}.`,
            },
        });
    }

    private lineText(line: Element): string {
        const parts: string[] = [];
        const walk = (nodes: readonly ChildNode[]): void => {
            for (const node of nodes) {
                if (!isTag(node)) {
                    if ("data" in node && typeof node.data === "string") parts.push(node.data);
                    continue;
                }
                if (hasClass(node, "ltx_tag") || hasClass(node, "ltx_note")) continue;
                if (node.name === "math") {
                    parts.push(mathText(node));
                    continue;
                }
                walk(node.children);
            }
        };
        walk(line.children);
        return parts.join("").replace(/\s+/g, " ").trim();
    }

    /** An algorithm's lines that hold any text, each as plain text and as spans. */
    private listingLines(root: Element): { text: string; spans: Span[] }[] {
        const leaves = leafLines(root.children);
        const lines = leaves.length > 0 ? leaves : findAll(root.children, (e) => e.name === "p");
        // Footnotes inside a line aren't collected, so the paper's footnote numbers don't move.
        const quiet: InlineContext = { referenceIds: this.referenceIds, addFootnote: () => "" };
        return lines
            .map((line) => ({
                text: this.lineText(line),
                spans: inlineSpans(line.children, quiet).filter(
                    (span) => span.kind !== "footnoteMark",
                ),
            }))
            .filter((line) => line.text !== "");
    }

    private algorithm(figure: Element, label: string, captionSpans: Span[]): void {
        const id = this.blockId();
        // A long caption ("Adam, our proposed algorithm... See section 2") is titled by its first sentence.
        const first = sentencesFromSpans(captionSpans, "caption", String)[0]?.spans ?? [];
        const title = plainText(first).replace(/\.$/, "");
        const listed = this.listingLines(figure);
        const lines = listed.map((line) => line.text);
        const name = label === "" ? "An algorithm" : label;
        const spokenName = spokenTitle(first).replace(/\.$/, "");
        this.push({
            type: "algorithm",
            id,
            label,
            title,
            lines,
            layout: algorithmLayout(listed.map((line) => line.spans)),
            announcement: {
                id: `${id}.1`,
                role: "body",
                spans: [{ kind: "text", text: label === "" ? "Algorithm" : label }],
                spoken: `${[name, spokenName].filter((p) => p !== "").join(", ")}, ${countWord(lines.length, "line")}.`,
            },
        });
    }

    private code(listing: Element, label: string | null): void {
        const lines = leafLines(listing.children).map((line) =>
            textContent(line, (e) => hasClass(e, "ltx_tag"))
                .replace(/\s+$/, "")
                .replace(/\u00a0/g, " "),
        );
        const trimmed = lines.filter((l, i) => l.trim() !== "" || (i > 0 && i < lines.length - 1));
        if (trimmed.length === 0) return;
        const id = this.blockId();
        const name = label === null || label === "" ? "A code listing" : label;
        this.push({
            type: "code",
            id,
            language: null,
            lines: trimmed,
            announcement: {
                id: `${id}.1`,
                role: "body",
                spans: [{ kind: "text", text: label ?? "Code" }],
                spoken: `${name}, ${countWord(trimmed.length, "line")}.`,
            },
        });
    }

    private list(list: Element): void {
        const id = this.blockId();
        let count = 0;
        const items: Sentence[][] = [];
        const children = elementChildren(list);
        const addItem = (spans: Span[]): void => {
            const sentences = sentencesFromSpans(spans, "body", () => `${id}.${++count}`);
            if (sentences.length > 0) items.push(sentences);
        };
        if (list.name === "dl") {
            for (let i = 0; i < children.length; i += 1) {
                const term = children[i];
                if (term?.name !== "dt") continue;
                const next = children[i + 1];
                const termText = collapse(textContent(term, isDecoration));
                const body = next?.name === "dd" ? inlineSpans(next.children, this.context()) : [];
                const head: Span[] =
                    termText === ""
                        ? []
                        : [
                              { kind: "emphasis", text: termText, style: "bold" },
                              { kind: "text", text: " " },
                          ];
                addItem(tidySpans([...head, ...body]));
            }
        } else {
            for (const item of children.filter((c) => c.name === "li")) {
                addItem(inlineSpans(item.children, this.context()));
            }
        }
        if (items.length > 0) this.push({ type: "list", id, ordered: list.name === "ol", items });
    }

    private parseBibliography(section: Element): void {
        const items = findAll(section.children, byClass("ltx_bibitem"));
        items.forEach((item, index) => {
            const id = `R${index + 1}`;
            const tag = findFirst(item.children, byClass("ltx_tag_bibitem"));
            const label = tag === null ? `[${index + 1}]` : collapse(textContent(tag));
            const blocks = findAll(item.children, byClass("ltx_bibblock"));
            const spans: Span[] = [];
            for (const block of blocks.length > 0 ? blocks : [item]) {
                spans.push(...inlineSpans(block.children, this.context()), {
                    kind: "text",
                    text: " ",
                });
            }
            this.addReference(id, label, tidySpans(spans), item);
        });
    }

    private parsePlainReferences(section: Element): void {
        this.plainReferences = true;
        const paragraphs = findAll(section.children, (e) => e.name === "p");
        paragraphs.forEach((p, index) => {
            const spans = inlineSpans(p.children, this.context());
            const text = plainText(spans);
            if (text === "") return;
            const label = /^\[[^\]]{1,20}\]/.exec(text)?.[0];
            const first = spans[0];
            const rest =
                label !== undefined && first?.kind === "text" && first.text.startsWith(label)
                    ? tidySpans([
                          { kind: "text", text: first.text.slice(label.length) },
                          ...spans.slice(1),
                      ])
                    : spans;
            this.addReference(`R${this.references.length + 1}`, label ?? `[${index + 1}]`, rest, p);
        });
    }

    private addReference(id: string, label: string, spans: Span[], element: Element): void {
        const text = plainText(spans);
        const links = findAll(element.children, (e) => e.name === "a").map(
            (a) => a.attribs["href"] ?? "",
        );
        const doiLink = links.find((href) => /doi\.org\/10\./.test(href));
        const doi =
            doiLink?.replace(/^.*doi\.org\//, "") ??
            /\b(10\.\d{4,9}\/[^\s,;]+[^\s,;.])/.exec(text)?.[1];
        const arxivLink = links.find((href) => /arxiv\.org\/(?:abs|pdf)\//.test(href));
        const arxivId =
            arxivLink?.replace(/^.*arxiv\.org\/(?:abs|pdf)\//, "").replace(/v\d+$/, "") ??
            /arXiv[:\s]*(?:preprint\s+arXiv:)?\s*(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})/i.exec(
                text,
            )?.[1];
        const url = links.find(
            (href) => /^https?:\/\//.test(href) && href !== doiLink && href !== arxivLink,
        );
        const reference: Reference = { id, label, sentence: { id, role: "reference", spans } };
        if (doi !== undefined) reference.doi = doi;
        if (arxivId !== undefined) reference.arxivId = arxivId;
        if (url !== undefined) reference.url = url;
        this.references.push(reference);
    }

    /** Citations written as plain text ("[H 1, H 2]") when the reference list is plain too. */
    private markPlainCitations(): void {
        const labels = new Map(this.references.map((r) => [r.label, r.id]));
        const mark = (sentence: Sentence): Sentence => ({
            ...sentence,
            spans: sentence.spans.flatMap((span) =>
                span.kind === "text" ? citationsIn(span.text, labels) : [span],
            ),
        });
        for (const draft of this.drafts) {
            draft.blocks = draft.blocks.map((block) => {
                if (block.type === "paragraph")
                    return { ...block, sentences: block.sentences.map(mark) };
                if (block.type === "list")
                    return { ...block, items: block.items.map((item) => item.map(mark)) };
                return block;
            });
        }
    }

    private htmlAuthors(article: Element): Author[] {
        const names = findAll(article.children, byClass("ltx_personname")).flatMap((person) =>
            collapse(
                textContent(
                    person,
                    (e) =>
                        hasClass(e, "ltx_note") ||
                        e.name === "br" ||
                        hasClass(e, "ltx_author_notes"),
                ),
            )
                .split(/\s*,\s*|\s+and\s+/)
                .map((n) => n.replace(/[*†‡§¶∗]+/g, "").trim())
                .filter((n) => n !== "" && !n.includes("@")),
        );
        return names.map((name) => ({ name }));
    }

    private finish(article: Element): ParsedPaper {
        const { metadata } = this.options;
        const titleElement = findFirst(article.children, (e) => e.name === "h1");
        const htmlTitle =
            titleElement === null
                ? ""
                : collapse(textContent(titleElement, (e) => hasClass(e, "ltx_note")));
        const title = collapse(metadata?.title ?? htmlTitle) || "Untitled paper";
        const authors =
            metadata?.authors && metadata.authors.length > 0
                ? metadata.authors
                : this.htmlAuthors(article);

        if (!this.drafts.some((d) => d.kind === "abstract") && metadata?.abstract) {
            this.drafts.unshift({
                key: "S0",
                kind: "abstract",
                number: "",
                titleSpans: [{ kind: "text", text: "Abstract" }],
                blocks: [],
            });
            const abstract = this.drafts[0] as SectionDraft;
            const spans = abstractSpans(metadata.abstract);
            abstract.blocks.push({
                type: "paragraph",
                id: "S0.B1",
                sentences: sentencesFromSpans(spans, "body", (k) => `S0.B1.${k + 1}`),
            });
        }

        if (this.plainReferences) this.markPlainCitations();
        const kept = this.drafts.filter((d) => d.blocks.length > 0);
        const renumber = new Map<string, string>();
        const sections: Section[] = kept.map((draft, index) => {
            const id = `S${index + 1}`;
            renumber.set(draft.key, id);
            const title =
                plainText(draft.titleSpans) ||
                (draft.kind === "abstract" ? "Abstract" : "Untitled section");
            const prefix = draft.kind === "appendix" ? "Appendix" : "Section";
            const spoken =
                draft.kind === "abstract"
                    ? "Abstract."
                    : /^appendi(?:x|ces)$/i.test(title)
                      ? withStop(
                            `Appendix ${/^[A-Z]$/.test(draft.number) ? draft.number : ""}`.trim(),
                        )
                      : headingSpoken(
                            prefix,
                            draft.number,
                            draft.titleSpans.length > 0
                                ? draft.titleSpans
                                : [{ kind: "text", text: title }],
                        );
            return {
                id,
                kind: draft.kind,
                number: draft.number,
                title,
                short: shortLabel(draft.kind, draft.number, title),
                heading: {
                    id: `${id}.H`,
                    role: "heading",
                    spans:
                        draft.titleSpans.length > 0
                            ? draft.titleSpans
                            : [{ kind: "text", text: title }],
                    spoken,
                },
                blocks: draft.blocks,
            };
        });
        // Dropping empty sections shifts section numbers; rewrite the ids made while parsing.
        for (const section of sections) {
            section.blocks = section.blocks.map((block) => renameBlock(block, renumber));
        }
        const figureImages = this.figureImages.map((entry) => ({
            blockId: renameId(entry.blockId, renumber),
            images: entry.images,
        }));

        let words = 0;
        for (const section of sections) {
            for (const block of section.blocks) {
                if (block.type === "paragraph") {
                    for (const sentence of block.sentences)
                        words += countWords(plainText(sentence.spans));
                }
                if (block.type === "list") {
                    for (const item of block.items)
                        for (const s of item) words += countWords(plainText(s.spans));
                }
            }
        }

        const document: Document = {
            id: this.options.id,
            modelVersion: DOCUMENT_MODEL_VERSION,
            title,
            shortTitle: shortTitleFor(title),
            authors,
            byline: bylineFor(authors),
            published: metadata?.published ?? null,
            abstract: metadata?.abstract ? collapse(metadata.abstract) : htmlAbstract(article),
            source: {
                kind: "arxiv",
                arxivId: this.options.arxivId,
                version: this.options.version ?? metadata?.version ?? null,
                htmlUrl: this.options.htmlUrl,
                license: this.options.license ?? "none",
                categories: metadata?.categories ?? [],
            },
            pageCount: metadata?.pageCount ?? null,
            cover: null,
            sections,
            footnotes: this.footnotes.filter((f) => f.sentences.length > 0),
            references: this.references,
        };
        return { document, figureImages, words };
    }
}

const CONTINUATION =
    /^\s*(?:[=<>+-]|\\(?:leq|geq|le|ge|approx|neq|propto|sim|cdot|times|quad|qquad)\b)/;

/** Whether brackets and braces in TeX are balanced, ignoring escaped ones. */
function balanced(tex: string): boolean {
    const plain = tex.replace(/\\[{}[\]()|]/g, "").replace(/\\(?:left|right)\.?/g, "");
    let depth = 0;
    for (const ch of plain) {
        if (ch === "(" || ch === "[" || ch === "{") depth += 1;
        if (ch === ")" || ch === "]" || ch === "}") depth -= 1;
    }
    return depth === 0;
}

/** Splits text around bracketed citations whose every part is a reference label. */
export function citationsIn(text: string, labels: ReadonlyMap<string, string>): Span[] {
    const spans: Span[] = [];
    let last = 0;
    for (const match of text.matchAll(/\[([^[\]]{1,60})\]/g)) {
        const parts = (match[1] ?? "").split(/\s*,\s*/);
        const ids = parts.map((part) => labels.get(`[${part.trim()}]`));
        if (ids.some((id) => id === undefined)) continue;
        const index = match.index ?? 0;
        if (index > last) spans.push({ kind: "text", text: text.slice(last, index) });
        spans.push({
            kind: "citation",
            text: match[0],
            referenceIds: ids.filter((id): id is string => id !== undefined),
            spoken: parts.map((p) => p.trim()).join(" and "),
        });
        last = index + match[0].length;
    }
    if (last < text.length) spans.push({ kind: "text", text: text.slice(last) });
    return spans;
}

/** Listing lines that hold no lines of their own (some algorithms nest a listing in a line). */
function leafLines(roots: readonly ChildNode[]): Element[] {
    const out: Element[] = [];
    for (const line of findAll(roots, byClass("ltx_listingline"))) {
        const inner = leafLines(line.children);
        if (inner.length > 0) out.push(...inner);
        else out.push(line);
    }
    return out;
}

function renameId(id: string, renumber: ReadonlyMap<string, string>): string {
    return id.replace(/^S\d+/, (old) => renumber.get(old) ?? old);
}

function renameSentence(sentence: Sentence, renumber: ReadonlyMap<string, string>): Sentence {
    return { ...sentence, id: renameId(sentence.id, renumber) };
}

function renameBlock(block: Block, renumber: ReadonlyMap<string, string>): Block {
    const id = renameId(block.id, renumber);
    const s = (sentence: Sentence) => renameSentence(sentence, renumber);
    switch (block.type) {
        case "paragraph":
            return { ...block, id, sentences: block.sentences.map(s) };
        case "heading":
        case "equation":
            return { ...block, id, sentence: s(block.sentence) };
        case "figure":
            return { ...block, id, caption: block.caption.map(s) };
        case "table":
            return {
                ...block,
                id,
                caption: block.caption.map(s),
                announcement: s(block.announcement),
            };
        case "algorithm":
        case "code":
            return { ...block, id, announcement: s(block.announcement) };
        case "list":
            return { ...block, id, items: block.items.map((item) => item.map(s)) };
    }
}

function shortLabel(kind: SectionKind, number: string, title: string): string {
    if (kind === "abstract") return "Abs";
    if (number !== "" && number.length <= 3) return number;
    if (kind === "acknowledgements") return "Ack";
    if (number !== "") return number.slice(0, 3);
    const word =
        title
            .replace(/[^\p{L}\p{N}\s]/gu, "")
            .trim()
            .split(/\s+/)[0] ?? "";
    return word.slice(0, 3) || "§";
}

function htmlAbstract(article: Element): string | null {
    const abstract = findFirst(article.children, byClass("ltx_abstract"));
    if (abstract === null) return null;
    const text = collapse(
        textContent(abstract, (e) => /^h\d$/.test(e.name) || hasClass(e, "ltx_note")),
    );
    return text === "" ? null : text;
}

/** arXiv's abstract text, with TeX between dollar signs as maths. */
export function abstractSpans(abstract: string): Span[] {
    const spans: Span[] = [];
    const parts = abstract.split(/(\$[^$]+\$)/);
    for (const part of parts) {
        if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
            spans.push({ kind: "math", tex: part.slice(1, -1).trim() });
        } else if (part !== "") {
            spans.push({ kind: "text", text: part });
        }
    }
    return tidySpans(spans);
}

export function parsePaper(html: string, options: ParseOptions): ParsedPaper {
    return new PaperParser(options).parse(html);
}
