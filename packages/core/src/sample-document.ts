import type { Document, Sentence, Span } from "./document.ts";

/** A small paper used by the tests: every block type, a footnote, citations and references. */

function sentence(id: string, text: string, role: Sentence["role"] = "body"): Sentence {
    return { id, role, spans: [{ kind: "text", text }] };
}

function withSpans(id: string, spans: Span[]): Sentence {
    return { id, role: "body", spans };
}

export function sampleDocument(): Document {
    return {
        id: "doc",
        modelVersion: 1,
        title: "Routed Sparse Attention",
        shortTitle: "Routed attention",
        authors: [{ name: "Ada Arora" }, { name: "Lin Wei" }],
        byline: "Arora and Wei",
        published: "2024-03-01",
        abstract: "We route queries to blocks.",
        source: {
            kind: "arxiv",
            arxivId: "2403.00001",
            version: null,
            htmlUrl: "https://arxiv.org/html/2403.00001",
            license: "cc-by-4.0",
            categories: ["cs.LG"],
        },
        pageCount: 10,
        cover: null,
        sections: [
            {
                id: "S1",
                kind: "abstract",
                number: "",
                title: "Abstract",
                short: "Abs",
                heading: sentence("S1.H", "Abstract", "heading"),
                blocks: [
                    {
                        type: "paragraph",
                        id: "S1.B1",
                        sentences: [
                            sentence("S1.B1.1", "We route each query to a few blocks."),
                            withSpans("S1.B1.2", [
                                { kind: "text", text: "This is faster than dense attention " },
                                {
                                    kind: "citation",
                                    text: "[1]",
                                    referenceIds: ["R1"],
                                    spoken: "Vaswani and others, 2017",
                                },
                                { kind: "text", text: "." },
                            ]),
                        ],
                    },
                ],
            },
            {
                id: "S2",
                kind: "body",
                number: "1",
                title: "Introduction",
                short: "1",
                heading: {
                    ...sentence("S2.H", "1 Introduction", "heading"),
                    spoken: "Section 1, Introduction.",
                },
                blocks: [
                    {
                        type: "paragraph",
                        id: "S2.B1",
                        sentences: [
                            withSpans("S2.B1.1", [
                                { kind: "text", text: "Attention costs grow with length" },
                                { kind: "footnoteMark", mark: "1", footnoteId: "F1" },
                                { kind: "text", text: "." },
                            ]),
                            withSpans("S2.B1.2", [
                                { kind: "text", text: "Each query sees " },
                                { kind: "math", tex: "k", spoken: "k" },
                                { kind: "text", text: " blocks." },
                            ]),
                        ],
                    },
                    {
                        type: "heading",
                        id: "S2.B2",
                        level: 2,
                        number: "1.1",
                        sentence: sentence("S2.B2.1", "1.1 Setting", "heading"),
                    },
                    {
                        type: "equation",
                        id: "S2.B3",
                        tex: "y = softmax(QK^T)V",
                        number: "(1)",
                        sentence: {
                            ...sentence("S2.B3.1", ""),
                            spoken: "y equals softmax of Q K transpose, times V",
                        },
                    },
                    {
                        type: "figure",
                        id: "S2.B4",
                        label: "Figure 1",
                        image: null,
                        caption: [sentence("S2.B4.C1", "Speed against length.", "caption")],
                    },
                ],
            },
            {
                id: "S3",
                kind: "body",
                number: "2",
                title: "Method",
                short: "2",
                heading: {
                    ...sentence("S3.H", "2 Method", "heading"),
                    spoken: "Section 2, Method.",
                },
                blocks: [
                    {
                        type: "algorithm",
                        id: "S3.B1",
                        label: "Algorithm 1",
                        title: "Routed attention",
                        lines: ["for each query", "pick blocks", "attend"],
                        announcement: {
                            ...sentence("S3.B1.1", ""),
                            spoken: "Algorithm 1, routed attention, three lines.",
                        },
                    },
                    {
                        type: "table",
                        id: "S3.B2",
                        label: "Table 1",
                        rows: [[[{ kind: "text", text: "a" }]]],
                        caption: [sentence("S3.B2.C1", "Results on two tasks.", "caption")],
                        announcement: { ...sentence("S3.B2.1", ""), spoken: "Table 1, one row." },
                    },
                    {
                        type: "list",
                        id: "S3.B3",
                        ordered: true,
                        items: [
                            [sentence("S3.B3.1", "First, route.")],
                            [sentence("S3.B3.2", "Then attend.")],
                        ],
                    },
                ],
            },
        ],
        footnotes: [
            {
                id: "F1",
                mark: "1",
                sentences: [sentence("F1.1", "Quadratically, in fact.", "footnote")],
            },
        ],
        references: [
            {
                id: "R1",
                label: "[1]",
                sentence: sentence(
                    "R1.1",
                    "Vaswani et al. Attention is all you need. 2017.",
                    "reference",
                ),
            },
            {
                id: "R2",
                label: "[2]",
                sentence: sentence("R2.1", "Child et al. Sparse transformers. 2019.", "reference"),
            },
        ],
    };
}
