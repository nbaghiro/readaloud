import type { Block, Document, Sentence, Span } from "@readaloud/core/document";
import { describe, expect, it } from "vitest";
import { citationsIn, parsePaper, resolveUrl } from "./parse.ts";
import { savedPage } from "./saved-page.ts";

const attention = parsePaper(savedPage("1706.03762/ar5iv.html"), {
    id: "fixture",
    arxivId: "1706.03762",
    version: null,
    htmlUrl: "https://ar5iv.labs.arxiv.org/html/1706.03762",
    license: "arxiv-nonexclusive-1.0",
});
const mamba = parsePaper(savedPage("2312.00752/page.html"), {
    id: "fixture",
    arxivId: "2312.00752",
    version: "v2",
    htmlUrl: "https://arxiv.org/html/2312.00752",
});
const perelman = parsePaper(savedPage("math_0211159/page.html"), {
    id: "fixture",
    arxivId: "math/0211159",
    version: null,
    htmlUrl: "https://arxiv.org/html/math/0211159",
    metadata: {
        arxivId: "math/0211159",
        version: "v1",
        title: "The entropy formula for the Ricci flow and its geometric applications",
        abstract: "We present a monotonic expression for the Ricci flow, valid in all dimensions.",
        authors: [{ name: "Grisha Perelman" }],
        published: "2002-11-11",
        updated: null,
        categories: ["math.DG"],
        comment: "39 pages",
        doi: null,
        pageCount: 39,
    },
});

function blocks(doc: Document, type: Block["type"]): Block[] {
    return doc.sections.flatMap((s) => s.blocks.filter((b) => b.type === type));
}

function allSentences(doc: Document): Sentence[] {
    const out: Sentence[] = [];
    for (const section of doc.sections) {
        out.push(section.heading);
        for (const block of section.blocks) {
            if (block.type === "paragraph") out.push(...block.sentences);
            if (block.type === "heading" || block.type === "equation") out.push(block.sentence);
            if (block.type === "figure") out.push(...block.caption);
            if (block.type === "table") out.push(block.announcement, ...block.caption);
            if (block.type === "algorithm" || block.type === "code") out.push(block.announcement);
            if (block.type === "list") for (const item of block.items) out.push(...item);
        }
    }
    return out;
}

function text(spans: readonly Span[]): string {
    return spans
        .map((s) => (s.kind === "math" ? `$${s.tex}$` : s.kind === "footnoteMark" ? "" : s.text))
        .join("");
}

describe("an old paper from ar5iv (Attention Is All You Need)", () => {
    const doc = attention.document;

    it("keeps the sections in order, with the abstract first and the appendix after the references", () => {
        expect(doc.sections.map((s) => `${s.number} ${s.title}`.trim())).toEqual([
            "Abstract",
            "1 Introduction",
            "2 Background",
            "3 Model Architecture",
            "4 Why Self-Attention",
            "5 Training",
            "6 Results",
            "7 Conclusion",
            "Attention Visualizations",
        ]);
        expect(doc.sections.map((s) => s.kind)).toEqual([
            "abstract",
            "body",
            "body",
            "body",
            "body",
            "body",
            "body",
            "body",
            "appendix",
        ]);
        expect(doc.sections.map((s) => s.short)).toEqual([
            "Abs",
            "1",
            "2",
            "3",
            "4",
            "5",
            "6",
            "7",
            "Att",
        ]);
        expect(doc.sections[3]?.heading.spoken).toBe("Section 3, Model Architecture.");
    });

    it("leaves out the permission note above the abstract", () => {
        expect(
            allSentences(doc).some((s) => text(s.spans).includes("hereby grants permission")),
        ).toBe(false);
    });

    it("reads the scaled dot-product attention equation in words, with its number", () => {
        const equation = blocks(doc, "equation").find(
            (b) => b.type === "equation" && b.number === "(1)",
        );
        expect(equation?.type === "equation" && equation.tex).toBe(
            "\\mathrm{Attention}(Q,K,V)=\\mathrm{softmax}(\\frac{QK^{T}}{\\sqrt{d_{k}}})V",
        );
        expect(equation?.type === "equation" && equation.sentence.spoken).toBe(
            "Attention of Q, K, V, equals softmax of Q K transpose over the square root of d sub k, times V",
        );
    });

    it("finds figures with their labels, captions and images", () => {
        const figures = blocks(doc, "figure");
        expect(figures.length).toBe(5);
        const first = figures[0];
        expect(first?.type === "figure" && first.label).toBe("Figure 1");
        expect(first?.type === "figure" && first.image?.uri).toBe(
            "https://ar5iv.labs.arxiv.org/html/1706.03762/assets/Figures/ModalNet-21.png",
        );
        expect(first?.type === "figure" && text(first.caption[0]?.spans ?? [])).toBe(
            "The Transformer - model architecture.",
        );
        expect(first?.type === "figure" && first.caption[0]?.role).toBe("caption");
    });

    it("announces tables instead of reading them", () => {
        const table = blocks(doc, "table")[0];
        expect(table?.type === "table" && table.label).toBe("Table 1");
        expect(table?.type === "table" && table.announcement.spoken).toBe(
            "Table 1, with four columns and six rows.",
        );
    });

    it("marks numbered citations and links them to the reference list", () => {
        const sentence = allSentences(doc).find((s) =>
            text(s.spans).startsWith("Most competitive neural"),
        );
        const citation = sentence?.spans.find((s) => s.kind === "citation");
        expect(citation).toEqual({
            kind: "citation",
            text: "[5, 2, 35]",
            referenceIds: ["R5", "R2", "R35"],
            spoken: "references 5, 2 and 35",
        });
    });

    it("gathers the reference list with labels and arXiv ids", () => {
        expect(doc.references.length).toBe(40);
        expect(doc.references[0]).toMatchObject({ id: "R1", label: "[1]", arxivId: "1607.06450" });
        expect(text(doc.references[0]?.sentence.spans ?? [])).toBe(
            "Jimmy Lei Ba, Jamie Ryan Kiros, and Geoffrey E Hinton. Layer normalization. arXiv preprint arXiv:1607.06450, 2016.",
        );
        expect(doc.references[0]?.sentence.role).toBe("reference");
    });

    it("keeps footnotes, with a marker where each one is cited", () => {
        expect(doc.footnotes.map((f) => f.id)).toEqual(["F1", "F2"]);
        expect(text(doc.footnotes[0]?.sentences[0]?.spans ?? [])).toMatch(
            /^To illustrate why the dot products/,
        );
        const marked = allSentences(doc).find((s) =>
            s.spans.some((x) => x.kind === "footnoteMark"),
        );
        expect(
            marked?.spans.at(-1)?.kind === "text" || marked?.spans.at(-2)?.kind === "footnoteMark",
        ).toBe(true);
    });

    it("gives every sentence a unique id in the documented pattern", () => {
        const ids = allSentences(doc).map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) expect(id).toMatch(/^S\d+\.(?:H|B\d+\.(?:C)?\d+)$/);
    });
});

describe("a modern paper from arxiv.org/html (Mamba)", () => {
    const doc = mamba.document;

    it("has the abstract, six body sections and five appendices", () => {
        expect(doc.sections.map((s) => s.kind).join(" ")).toBe(
            "abstract body body body body body body appendix appendix appendix appendix appendix",
        );
        expect(doc.sections[7]?.heading.spoken).toBe(
            "Appendix A, Discussion: Selection Mechanism.",
        );
        expect(doc.shortTitle).toBe("Mamba");
    });

    it("keeps algorithms whole, with their lines in Unicode and an announcement", () => {
        const algorithm = blocks(doc, "algorithm")[0];
        expect(algorithm?.type === "algorithm" && algorithm.label).toBe("Algorithm 1");
        expect(algorithm?.type === "algorithm" && algorithm.title).toBe("SSM (S4)");
        expect(algorithm?.type === "algorithm" && algorithm.lines[0]).toBe("x:(B,L,D)");
        expect(algorithm?.type === "algorithm" && algorithm.lines.at(-1)).toBe("return y");
        expect(algorithm?.type === "algorithm" && algorithm.announcement.spoken).toBe(
            "Algorithm 1, SSM (S4), nine lines.",
        );
    });

    it("keeps each captioned panel of a float as its own figure, without moving later ids", () => {
        const figures = blocks(doc, "figure").filter((b) => b.type === "figure");
        expect(figures.every((b) => b.type === "figure" && b.label !== "")).toBe(true);
        const panels = figures
            .filter((b) => b.id.startsWith("S5.B45"))
            .map((b) => (b.type === "figure" ? `${b.id} ${b.label}` : ""));
        expect(panels).toEqual(["S5.B45 Figure 8", "S5.B45b Figure 9"]);
        expect(figures.find((b) => b.type === "figure" && b.label === "Figure 12")?.id).toBe(
            "S5.B61",
        );
    });

    it("lays algorithm lines out with bold keywords and maths as TeX", () => {
        const algorithm = blocks(doc, "algorithm")[0];
        const layout = algorithm?.type === "algorithm" ? (algorithm.layout ?? []) : [];
        expect(layout).toHaveLength(9);
        expect(layout[0]?.spans.some((span) => span.kind === "math")).toBe(true);
        expect(layout.at(-1)?.spans[0]).toEqual({
            kind: "emphasis",
            text: "return",
            style: "bold",
        });
    });

    it("keeps the names of a textual citation in the sentence and cites only the year", () => {
        const sentence = allSentences(doc).find((s) =>
            text(s.spans).includes("Theorem 1 is an improvement of Gu"),
        );
        expect(sentence?.spans.find((s) => s.kind === "citation")).toEqual({
            kind: "citation",
            text: "(2021, Lemma 3.1)",
            referenceIds: ["R40"],
            spoken: "2021, Lemma 3.1",
        });
        expect(text(sentence?.spans ?? [])).toContain("improvement of Gu et al. (2021, Lemma 3.1)");
    });

    it("reads author-year citations as names and years", () => {
        const sentence = allSentences(doc).find((s) =>
            text(s.spans).startsWith("Hardware-friendly primitives"),
        );
        const spoken = sentence?.spans
            .filter((s) => s.kind === "citation")
            .map((s) => s.kind === "citation" && s.spoken);
        expect(spoken).toEqual([
            "Krizhevsky and colleagues, 2012",
            "Bahdanau and colleagues, 2015; Vaswani and colleagues, 2017",
        ]);
    });

    it("resolves figure images against the page and lists every panel", () => {
        const first = blocks(doc, "figure")[0];
        expect(first?.type === "figure" && first.image?.uri).toBe(
            "https://arxiv.org/html/2312.00752v2/selection.svg",
        );
        expect(mamba.figureImages.length).toBeGreaterThan(5);
        expect(
            mamba.figureImages.every((f) => f.images.every((i) => i.url.startsWith("https://"))),
        ).toBe(true);
    });

    it("splits sentences without breaking on abbreviations", () => {
        const sentence = allSentences(doc).find((s) =>
            text(s.spans).startsWith("This can be seen from the fact"),
        );
        expect(text(sentence?.spans ?? [])).toBe(
            "This can be seen from the fact that autoregressive inference requires explicitly storing the entire context (i.e. the KV cache), which directly causes the slow linear-time inference and quadratic-time training of Transformers.",
        );
    });

    it("counts the words of the body for the empty-page test", () => {
        expect(mamba.words).toBeGreaterThan(10000);
    });
});

describe("a maths-heavy paper (Perelman, 2002)", () => {
    const doc = perelman.document;

    it("takes the abstract from the metadata when the page has none", () => {
        expect(doc.sections[0]?.kind).toBe("abstract");
        expect(
            text(
                (doc.sections[0]?.blocks[0] as { sentences: Sentence[] }).sentences[0]?.spans ?? [],
            ),
        ).toBe("We present a monotonic expression for the Ricci flow, valid in all dimensions.");
        expect(doc.sections[1]?.title).toBe("Introduction");
        expect(doc.sections[2]?.heading.spoken).toBe("Section 1, Ricci flow as a gradient flow.");
        expect(doc.sections.length).toBe(15);
    });

    it("reads display equations in words and joins a derivation split across displays", () => {
        const equations = blocks(doc, "equation");
        expect(equations.length).toBeGreaterThan(60);
        const unreadable = equations.filter(
            (e) => e.type === "equation" && /equation/.test(e.sentence.spoken ?? ""),
        );
        expect(unreadable.length / equations.length).toBeLessThan(0.05);
        const first = equations[0];
        expect(
            first?.type === "equation" && first.tex.startsWith("\\delta\\mathcal{F}(v_{ij},h)"),
        ).toBe(true);
        expect(first?.type === "equation" && first.tex).toContain("=\\int_{M}{e^{-f}[-v_{ij}");
    });

    it("keeps theorem labels at the start of their paragraph", () => {
        const sentence = allSentences(doc).find((s) => text(s.spans) === "1.2 Proposition.");
        expect(sentence?.spans[0]).toEqual({
            kind: "emphasis",
            text: "1.2 Proposition.",
            style: "bold",
        });
    });

    it("parses a plain reference list into references", () => {
        expect(doc.references.length).toBe(27);
        expect(doc.references[0]?.label).toBe("[A]");
        expect(text(doc.references[0]?.sentence.spans ?? [])).toMatch(
            /^M\.T\.Anderson Scalar curvature/,
        );
        expect(doc.references.at(-1)?.arxivId).toBe("math.DG/0211065");
        expect(doc.sections.some((s) => s.title === "References")).toBe(false);
    });

    it("marks plain-text citations that match the reference labels", () => {
        const sentence = allSentences(doc).find((s) =>
            text(s.spans).includes("introduced by Richard Hamilton"),
        );
        expect(sentence?.spans.find((s) => s.kind === "citation")).toEqual({
            kind: "citation",
            text: "[H 1]",
            referenceIds: ["R14"],
            spoken: "H 1",
        });
    });

    it("uses the metadata for the byline, the running head and the page count", () => {
        expect(doc.byline).toBe("Perelman");
        expect(doc.shortTitle).toBe("The entropy formula");
        expect(doc.pageCount).toBe(39);
        expect(doc.published).toBe("2002-11-11");
    });
});

describe("a page that only links to its PDF (Adam, v9)", () => {
    it("parses to almost no words, so the fetch falls back", () => {
        const parsed = parsePaper(savedPage("1412.6980/page-v9.html"), {
            id: "fixture",
            arxivId: "1412.6980",
            version: "v9",
            htmlUrl: "https://arxiv.org/html/1412.6980v9",
        });
        expect(parsed.words).toBeLessThan(20);
    });
});

describe("resolveUrl", () => {
    it("resolves relative, root-relative and absolute image links", () => {
        expect(resolveUrl("2312.00752v2/x.svg", "https://arxiv.org/html/2312.00752")).toBe(
            "https://arxiv.org/html/2312.00752v2/x.svg",
        );
        expect(
            resolveUrl(
                "/html/1706.03762/assets/a.png",
                "https://ar5iv.labs.arxiv.org/html/1706.03762",
            ),
        ).toBe("https://ar5iv.labs.arxiv.org/html/1706.03762/assets/a.png");
        expect(resolveUrl("https://example.org/a.png", "https://arxiv.org/html/1")).toBe(
            "https://example.org/a.png",
        );
    });
});

it("throws on a page with no LaTeXML article", () => {
    expect(() =>
        parsePaper("<html><body><p>Not found</p></body></html>", {
            id: "x",
            arxivId: "1",
            version: null,
            htmlUrl: "https://arxiv.org/html/1",
        }),
    ).toThrow();
});

describe("citationsIn", () => {
    const labels = new Map([
        ["[H 1]", "R1"],
        ["[H 2]", "R2"],
    ]);

    it("splits out citations whose parts are all labels", () => {
        expect(citationsIn("by Hamilton [H 1,H 2] on [0,T].", labels)).toEqual([
            { kind: "text", text: "by Hamilton " },
            {
                kind: "citation",
                text: "[H 1,H 2]",
                referenceIds: ["R1", "R2"],
                spoken: "H 1 and H 2",
            },
            { kind: "text", text: " on [0,T]." },
        ]);
    });
});
