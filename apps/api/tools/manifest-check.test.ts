import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Document } from "@readaloud/core/document";
import type { TestAccount } from "../src/test-accounts.ts";
import { checkManifest, sentenceNear } from "./manifest-check.ts";

const document: Document = {
    id: "paper",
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

const account = (papers: TestAccount["papers"]): TestAccount => ({
    email: "amara.okafor@example.org",
    name: null,
    plan: "trial",
    onboarded: true,
    folders: [],
    settings: { voiceId: "theo", speed: 1, theme: "system", fields: [] },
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
            'amara.okafor@example.org: no sentence in 1 contains "gating"',
            'amara.okafor@example.org: 1 has no section "Results"',
            "amara.okafor@example.org: 2 wasn't built",
        ]);
    });
});
