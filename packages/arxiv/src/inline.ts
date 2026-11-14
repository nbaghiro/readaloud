import type { Span } from "@readaloud/core/document";
import { type ChildNode, isTag, isText } from "domhandler";
import { type Element, classes, collapse, findAll, hasClass, textContent } from "./dom.ts";
import { mathTex } from "./math.ts";

/** What the inline walker needs from the parse around it. */
export type InlineContext = {
    /** Bibliography anchors ("bib.bibx12") to reference ids ("R12"). */
    referenceIds: ReadonlyMap<string, string>;
    /** Records a footnote's content and returns its id and mark. */
    addFootnote: (mark: string, content: ChildNode[]) => string;
};

type Style = "italic" | "bold" | "code" | null;

const SKIPPED_CLASSES = [
    "ltx_tag",
    "ltx_ERROR",
    "ltx_rule",
    "ltx_note_mark",
    "ltx_role_footnotemark",
    "ltx_note_frontmatter",
    "ltx_role_thanks",
    "ltx_author_notes",
    "ltx_pagination",
];

/** Font-size and style switches LaTeXML sometimes leaves in the text ("\\small2⃝"). */
const STRAY_TEX =
    /\\(?:small|footnotesize|scriptsize|tiny|normalsize|large|Large|LARGE|huge|bf|it|rm|sf|tt|em|scshape|selectfont)(?![a-zA-Z]) ?/g;

const SKIPPED_TAGS = new Set([
    "script",
    "style",
    "img",
    "object",
    "svg",
    "figure",
    "button",
    "nav",
]);

function styleOf(element: Element, inherited: Style): Style {
    if (inherited === "code") return "code";
    const names = classes(element);
    if (
        element.name === "code" ||
        element.name === "tt" ||
        names.includes("ltx_font_typewriter") ||
        names.includes("ltx_verbatim")
    ) {
        return "code";
    }
    if (element.name === "b" || element.name === "strong" || names.includes("ltx_font_bold")) {
        return inherited ?? "bold";
    }
    if (
        element.name === "em" ||
        element.name === "i" ||
        names.includes("ltx_emph") ||
        names.includes("ltx_font_italic")
    ) {
        return inherited ?? "italic";
    }
    return inherited;
}

function textSpan(text: string, style: Style): Span {
    if (style === "code") return { kind: "code", text };
    if (style === null) return { kind: "text", text };
    return { kind: "emphasis", text, style };
}

/** "(Arora & Lin, 2023; Smith et al., 2020)" read as "Arora and Lin, 2023; Smith and colleagues, 2020". */
export function spokenCitation(shown: string): string {
    const trimmed = shown.trim();
    // Brackets come off as a pair, so "Lieber et al. (2021)" keeps both of its own.
    const wrapped = /^\(.*\)$/s.test(trimmed) || /^\[.*\]$/s.test(trimmed);
    const inner = (wrapped ? trimmed.slice(1, -1) : trimmed).trim();
    // A bracketed year after the names ("(2021)", "(2019a, 2020)") is read as years.
    if (trimmed.startsWith("(") && /^\d{4}[a-z]?(?:\s*[,;]\s*\d{4}[a-z]?)*$/.test(inner)) {
        return inner;
    }
    // "[5, Theorem 1]": a reference and the place in it.
    const located = /^(\d+)\s*,\s*(\p{L}.*)$/su.exec(inner);
    if (trimmed.startsWith("[") && located !== null) {
        return `reference ${located[1] ?? ""}, ${located[2] ?? ""}`;
    }
    if (/^[\d\s,–-]+$/.test(inner)) {
        const parts = inner
            .split(/\s*,\s*/)
            .filter((p) => p !== "")
            .map((p) => p.replace(/\s*[–-]\s*/, " to "));
        if (parts.length === 1) {
            return parts[0]?.includes(" to ") ? `references ${parts[0]}` : `reference ${parts[0]}`;
        }
        const last = parts.pop();
        return `references ${parts.join(", ")} and ${last}`;
    }
    return inner
        .replace(/\s*&\s*/g, " and ")
        .replace(/\bet al\.?/g, "and colleagues")
        .replace(/\s+/g, " ");
}

function citationIds(element: Element, context: InlineContext): string[] {
    const ids: string[] = [];
    for (const link of findAll(element.children, (e) => e.name === "a")) {
        const href = link.attribs["href"] ?? "";
        const id = context.referenceIds.get(href.replace(/^.*#/, ""));
        if (id !== undefined && !ids.includes(id)) ids.push(id);
    }
    return ids;
}

/**
 * Textual citations ("Gu et al. (2021)", "Dao et al. [5]") keep the names in the sentence; only
 * the bracketed year or number is a citation.
 */
function textualCitation(cite: Element, context: InlineContext): Span[] {
    const spans: Span[] = [];
    for (const node of cite.children) {
        if (isText(node)) {
            spans.push({ kind: "text", text: node.data });
            continue;
        }
        if (!isTag(node)) continue;
        const shown = collapse(textContent(node));
        const ids = citationIds(node, context);
        const href = node.attribs["href"] ?? "";
        const own = context.referenceIds.get(href.replace(/^.*#/, ""));
        if (own !== undefined) ids.push(own);
        const match = /^(.*?)\s*(\([^()]*\)|\[[^[\]]*\])$/.exec(shown);
        if (match?.[1] !== undefined && match[2] !== undefined && match[1] !== "") {
            spans.push({ kind: "text", text: `${match[1]} ` });
            spans.push({
                kind: "citation",
                text: match[2],
                referenceIds: [...new Set(ids)],
                spoken: spokenCitation(match[2]),
            });
        } else if (shown !== "") {
            spans.push({
                kind: "citation",
                text: shown,
                referenceIds: [...new Set(ids)],
                spoken: spokenCitation(shown),
            });
        }
    }
    return spans;
}

/** "Gupta et al. (2022b)": names then a bracketed year, as natbib's plain cite gives in author-year styles. */
const AUTHOR_YEAR = /\p{L}.*\(\s*[^()]*\d{4}[a-z]?\s*\)$/u;

function citation(cite: Element, context: InlineContext): Span[] {
    const shown = collapse(textContent(cite));
    if (
        hasClass(cite, "ltx_citemacro_citet") ||
        hasClass(cite, "ltx_citemacro_citeauthor") ||
        (!/^[[(]/.test(shown) &&
            findAll(cite.children, (e) => e.name === "a").some((link) =>
                AUTHOR_YEAR.test(collapse(textContent(link))),
            ))
    ) {
        return textualCitation(cite, context);
    }
    if (shown === "") return [];
    return [
        {
            kind: "citation",
            text: shown,
            referenceIds: citationIds(cite, context),
            spoken: spokenCitation(shown),
        },
    ];
}

function footnote(note: Element, context: InlineContext): Span[] {
    const mark = collapse(
        textContent(findAll(note.children, (e) => hasClass(e, "ltx_note_mark"))[0] ?? note),
    );
    const content = findAll(note.children, (e) => hasClass(e, "ltx_note_content"))[0];
    if (content === undefined) return [];
    const footnoteId = context.addFootnote(mark, content.children);
    return [{ kind: "footnoteMark", mark, footnoteId }];
}

/** Display maths met inline (inside a list item or a table cell): each row as maths. */
function inlineEquation(table: Element): Span[] {
    const spans: Span[] = [];
    for (const math of findAll(table.children, (e) => e.name === "math")) {
        const tex = mathTex(math);
        if (tex.tex !== "") spans.push({ kind: "math", tex: tex.tex }, { kind: "text", text: " " });
    }
    return spans;
}

function walk(
    nodes: readonly ChildNode[],
    style: Style,
    context: InlineContext,
    out: Span[],
): void {
    for (const node of nodes) {
        if (isText(node)) {
            out.push(
                textSpan(style === "code" ? node.data : node.data.replace(STRAY_TEX, ""), style),
            );
            continue;
        }
        if (!isTag(node)) continue;
        const names = classes(node);
        if (SKIPPED_TAGS.has(node.name)) continue;
        if (node.name === "math") {
            const { tex, after } = mathTex(node);
            if (tex !== "") out.push({ kind: "math", tex });
            if (after !== "") out.push(textSpan(after, style));
            continue;
        }
        if (node.name === "cite") {
            out.push(...citation(node, context));
            continue;
        }
        if (names.includes("ltx_note")) {
            if (names.includes("ltx_role_footnote")) out.push(...footnote(node, context));
            continue;
        }
        if (SKIPPED_CLASSES.some((name) => names.includes(name))) continue;
        if (node.name === "table") {
            if (names.some((n) => n.startsWith("ltx_eqn") || n.startsWith("ltx_equation"))) {
                out.push(...inlineEquation(node));
            }
            continue;
        }
        if (node.name === "br") {
            out.push(textSpan(" ", style));
            continue;
        }
        if (node.name === "a") {
            const href = node.attribs["href"] ?? "";
            if (/^https?:\/\//.test(href) && style !== "code") {
                const text = collapse(textContent(node));
                if (text !== "") out.push({ kind: "link", text, href });
                continue;
            }
        }
        walk(node.children, styleOf(node, style), context, out);
    }
}

function sameKind(a: Span, b: Span): boolean {
    if (a.kind === "text" && b.kind === "text") return true;
    if (a.kind === "code" && b.kind === "code") return true;
    return a.kind === "emphasis" && b.kind === "emphasis" && a.style === b.style;
}

/** Merges neighbouring text, folds whitespace and trims the ends. */
export function tidySpans(spans: Span[]): Span[] {
    const merged: Span[] = [];
    for (const span of spans) {
        const last = merged[merged.length - 1];
        if (last !== undefined && "text" in last && "text" in span && sameKind(last, span)) {
            merged[merged.length - 1] = { ...last, text: last.text + span.text } as Span;
        } else {
            merged.push(span);
        }
    }
    const folded = merged.map((span) =>
        span.kind === "text" || span.kind === "emphasis" || span.kind === "code"
            ? ({ ...span, text: span.text.replace(/\s+/g, " ") } as Span)
            : span,
    );
    // Whitespace at a style change belongs outside the emphasis.
    const out: Span[] = [];
    for (const span of folded) {
        if (span.kind === "emphasis" || span.kind === "code") {
            const lead = /^\s+/.test(span.text);
            const trail = /\s+$/.test(span.text) && span.text.trim() !== "";
            if (lead) out.push({ kind: "text", text: " " });
            const text = span.text.trim();
            if (text !== "") out.push({ ...span, text });
            if (trail) out.push({ kind: "text", text: " " });
        } else {
            out.push(span);
        }
    }
    const result: Span[] = [];
    for (const span of out) {
        const last = result[result.length - 1];
        if (span.kind === "text" && last?.kind === "text") {
            result[result.length - 1] = {
                kind: "text",
                text: (last.text + span.text).replace(/\s+/g, " "),
            };
        } else {
            result.push(span);
        }
    }
    while (result[0]?.kind === "text" && result[0].text.trim() === "") result.shift();
    const first = result[0];
    if (first?.kind === "text") result[0] = { kind: "text", text: first.text.trimStart() };
    while (result.length > 0) {
        const last = result[result.length - 1];
        if (last?.kind !== "text") break;
        const text = last.text.trimEnd();
        if (text === "") result.pop();
        else {
            result[result.length - 1] = { kind: "text", text };
            break;
        }
    }
    return result.filter((span) => span.kind !== "text" || span.text !== "");
}

/** The spans for inline HTML content: text, emphasis, code, links, maths, citations, footnotes. */
export function inlineSpans(nodes: readonly ChildNode[], context: InlineContext): Span[] {
    const out: Span[] = [];
    walk(nodes, null, context, out);
    return tidySpans(out);
}

/** Plain text of spans as shown, with maths as its TeX, for titles and labels. */
export function plainText(spans: readonly Span[]): string {
    return collapse(
        spans
            .map((span) =>
                span.kind === "math" ? span.tex : span.kind === "footnoteMark" ? "" : span.text,
            )
            .join(""),
    );
}
