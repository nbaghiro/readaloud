import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Document } from "@readaloud/core/document";
import type { DemoAccount } from "./demo-manifest.ts";
import { checkManifest, sentenceNear } from "./manifest-check.ts";

const document: Document = {
    id: "fixture",
    modelVersion: 1,
    title: "A paper",
    shortTitle: "A paper",
    authors: [],
    byline: "",
    published: null,
    abstract: null,
    source: { kind: "paste" },
    pageCount: null,
    cover: null,
    footnotes: [],
    references: [],
    sections: [
        {
            id: "S1",
            kind: "body",
            number: "1",
            title: "Method",
            short: "1",
            heading: { id: "S1.H", role: "heading", spans: [{ kind: "text", text: "Method" }] },
            blocks: [
                {
                    type: "paragraph",
                    id: "S1.B1",
                    sentences: [
                        {
                            id: "S1.B1.1",
                            role: "body",
                            spans: [
                                { kind: "text", text: "The " },
                                { kind: "emphasis", text: "selection", style: "italic" },
                                { kind: "text", text: " mechanism   works." },
                            ],
                        },
                    ],
                },
            ],
        },
    ],
};

const account = (papers: DemoAccount["papers"]): DemoAccount => ({
    key: "researcher",
    email: "researcher@demo.readaloud.app",
    name: null,
    plan: "trial",
    folders: [],
    settings: { voiceId: "theo", speed: 1, theme: "system" },
    papers,
});

describe("sentenceNear", () => {
    it("finds text across spans, ignoring case and spacing", () => {
        assert.equal(sentenceNear(document, "Selection Mechanism works")?.id, "S1.B1.1");
        assert.equal(sentenceNear(document, "not there"), null);
    });
});

describe("checkManifest", () => {
    it("reports missing notes, sections and papers", async () => {
        const problems = await checkManifest(
            [
                account([
                    {
                        arxivId: "1",
                        folder: null,
                        progress: 0,
                        addedDaysAgo: 1,
                        sectionsOff: ["method", "Results"],
                        notes: [
                            { nearText: "selection mechanism", body: "" },
                            { nearText: "gating", body: "" },
                        ],
                    },
                    { arxivId: "2", folder: null, progress: 0, addedDaysAgo: 1 },
                ]),
            ],
            async (id) => (id === "1" ? document : null),
        );
        assert.deepEqual(problems, [
            'researcher: no sentence in 1 contains "gating"',
            'researcher: 1 has no section "Results"',
            "researcher: 2 wasn't built",
        ]);
    });
});
