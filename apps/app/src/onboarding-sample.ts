import type { Document } from "@readaloud/core/document";

/**
 * The page onboarding plays: the introduction of "Attention Is All You Need" (arXiv 1706.03762)
 * exactly as the parser reads it, bundled so it plays with no network. Only the section is kept;
 * its citations carry their own spoken text, so the reference list isn't needed. The test beside
 * it checks it against `apps/api/papers`.
 */
export const ONBOARDING_SAMPLE: Document = {
    id: "onboarding-sample",
    modelVersion: 1,
    title: "Attention Is All You Need",
    shortTitle: "Attention Is All You Need",
    authors: [
        {
            name: "Ashish Vaswani",
        },
        {
            name: "Noam Shazeer",
        },
        {
            name: "Niki Parmar",
        },
        {
            name: "Jakob Uszkoreit",
        },
        {
            name: "Llion Jones",
        },
        {
            name: "Aidan N. Gomez",
        },
        {
            name: "Lukasz Kaiser",
        },
        {
            name: "Illia Polosukhin",
        },
    ],
    byline: "Vaswani, Shazeer, Parmar et al.",
    published: "2017-06-12",
    abstract: null,
    source: {
        kind: "arxiv",
        arxivId: "1706.03762",
        version: "v7",
        htmlUrl: "https://arxiv.org/html/1706.03762",
        license: "arxiv-nonexclusive-1.0",
        categories: ["cs.CL", "cs.LG"],
    },
    pageCount: 15,
    cover: null,
    sections: [
        {
            id: "S2",
            kind: "body",
            number: "1",
            title: "Introduction",
            short: "1",
            heading: {
                id: "S2.H",
                role: "heading",
                spans: [
                    {
                        kind: "text",
                        text: "Introduction",
                    },
                ],
                spoken: "Section 1, Introduction.",
            },
            blocks: [
                {
                    type: "paragraph",
                    id: "S2.B1",
                    sentences: [
                        {
                            id: "S2.B1.1",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "Recurrent neural networks, long short-term memory ",
                                },
                                {
                                    kind: "citation",
                                    text: "[13]",
                                    referenceIds: ["R13"],
                                    spoken: "reference 13",
                                },
                                {
                                    kind: "text",
                                    text: " and gated recurrent ",
                                },
                                {
                                    kind: "citation",
                                    text: "[7]",
                                    referenceIds: ["R7"],
                                    spoken: "reference 7",
                                },
                                {
                                    kind: "text",
                                    text: " neural networks in particular, have been firmly established as state of the art approaches in sequence modeling and transduction problems such as language modeling and machine translation ",
                                },
                                {
                                    kind: "citation",
                                    text: "[35, 2, 5]",
                                    referenceIds: ["R35", "R2", "R5"],
                                    spoken: "references 35, 2 and 5",
                                },
                                {
                                    kind: "text",
                                    text: ".",
                                },
                            ],
                        },
                        {
                            id: "S2.B1.2",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "Numerous efforts have since continued to push the boundaries of recurrent language models and encoder-decoder architectures ",
                                },
                                {
                                    kind: "citation",
                                    text: "[38, 24, 15]",
                                    referenceIds: ["R38", "R24", "R15"],
                                    spoken: "references 38, 24 and 15",
                                },
                                {
                                    kind: "text",
                                    text: ".",
                                },
                            ],
                        },
                    ],
                },
                {
                    type: "paragraph",
                    id: "S2.B2",
                    sentences: [
                        {
                            id: "S2.B2.1",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "Recurrent models typically factor computation along the symbol positions of the input and output sequences.",
                                },
                            ],
                        },
                        {
                            id: "S2.B2.2",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "Aligning the positions to steps in computation time, they generate a sequence of hidden states ",
                                },
                                {
                                    kind: "math",
                                    tex: "h_{t}",
                                },
                                {
                                    kind: "text",
                                    text: ", as a function of the previous hidden state ",
                                },
                                {
                                    kind: "math",
                                    tex: "h_{t-1}",
                                },
                                {
                                    kind: "text",
                                    text: " and the input for position ",
                                },
                                {
                                    kind: "math",
                                    tex: "t",
                                },
                                {
                                    kind: "text",
                                    text: ".",
                                },
                            ],
                        },
                        {
                            id: "S2.B2.3",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "This inherently sequential nature precludes parallelization within training examples, which becomes critical at longer sequence lengths, as memory constraints limit batching across examples.",
                                },
                            ],
                        },
                        {
                            id: "S2.B2.4",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "Recent work has achieved significant improvements in computational efficiency through factorization tricks ",
                                },
                                {
                                    kind: "citation",
                                    text: "[21]",
                                    referenceIds: ["R21"],
                                    spoken: "reference 21",
                                },
                                {
                                    kind: "text",
                                    text: " and conditional computation ",
                                },
                                {
                                    kind: "citation",
                                    text: "[32]",
                                    referenceIds: ["R32"],
                                    spoken: "reference 32",
                                },
                                {
                                    kind: "text",
                                    text: ", while also improving model performance in case of the latter.",
                                },
                            ],
                        },
                        {
                            id: "S2.B2.5",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "The fundamental constraint of sequential computation, however, remains.",
                                },
                            ],
                        },
                    ],
                },
                {
                    type: "paragraph",
                    id: "S2.B3",
                    sentences: [
                        {
                            id: "S2.B3.1",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "Attention mechanisms have become an integral part of compelling sequence modeling and transduction models in various tasks, allowing modeling of dependencies without regard to their distance in the input or output sequences ",
                                },
                                {
                                    kind: "citation",
                                    text: "[2, 19]",
                                    referenceIds: ["R2", "R19"],
                                    spoken: "references 2 and 19",
                                },
                                {
                                    kind: "text",
                                    text: ".",
                                },
                            ],
                        },
                        {
                            id: "S2.B3.2",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "In all but a few cases ",
                                },
                                {
                                    kind: "citation",
                                    text: "[27]",
                                    referenceIds: ["R27"],
                                    spoken: "reference 27",
                                },
                                {
                                    kind: "text",
                                    text: ", however, such attention mechanisms are used in conjunction with a recurrent network.",
                                },
                            ],
                        },
                    ],
                },
                {
                    type: "paragraph",
                    id: "S2.B4",
                    sentences: [
                        {
                            id: "S2.B4.1",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "In this work we propose the Transformer, a model architecture eschewing recurrence and instead relying entirely on an attention mechanism to draw global dependencies between input and output.",
                                },
                            ],
                        },
                        {
                            id: "S2.B4.2",
                            role: "body",
                            spans: [
                                {
                                    kind: "text",
                                    text: "The Transformer allows for significantly more parallelization and can reach a new state of the art in translation quality after being trained for as little as twelve hours on eight P100 GPUs.",
                                },
                            ],
                        },
                    ],
                },
            ],
        },
    ],
    footnotes: [],
    references: [],
};
