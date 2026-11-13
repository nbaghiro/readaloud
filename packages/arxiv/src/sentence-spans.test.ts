import type { Span } from "@readaloud/core/document";
import { describe, expect, it } from "vitest";
import { sentencesFromSpans } from "./sentence-spans.ts";

const ids = (k: number) => `S1.B1.${k + 1}`;

describe("sentencesFromSpans", () => {
    it("cuts text spans at sentence boundaries", () => {
        const spans: Span[] = [
            { kind: "text", text: "First one. Second " },
            { kind: "emphasis", text: "two", style: "italic" },
            { kind: "text", text: ". Third." },
        ];
        expect(sentencesFromSpans(spans, "body", ids)).toEqual([
            { id: "S1.B1.1", role: "body", spans: [{ kind: "text", text: "First one." }] },
            {
                id: "S1.B1.2",
                role: "body",
                spans: [
                    { kind: "text", text: "Second " },
                    { kind: "emphasis", text: "two", style: "italic" },
                    { kind: "text", text: "." },
                ],
            },
            { id: "S1.B1.3", role: "body", spans: [{ kind: "text", text: "Third." }] },
        ]);
    });

    it("keeps maths, citations and footnote markers whole in their sentence", () => {
        const spans: Span[] = [
            { kind: "text", text: "Cost is " },
            { kind: "math", tex: "O(n^2)" },
            { kind: "text", text: " " },
            { kind: "citation", text: "[3]", referenceIds: ["R3"], spoken: "reference 3" },
            { kind: "text", text: "." },
            { kind: "footnoteMark", mark: "1", footnoteId: "F1" },
            { kind: "text", text: " We fix it." },
        ];
        const sentences = sentencesFromSpans(spans, "body", ids);
        expect(sentences.map((s) => s.spans.map((x) => x.kind))).toEqual([
            ["text", "math", "text", "citation", "text", "footnoteMark"],
            ["text"],
        ]);
    });

    it("drops sentences with nothing to read", () => {
        expect(sentencesFromSpans([{ kind: "text", text: " . " }], "body", ids)).toEqual([]);
        expect(sentencesFromSpans([], "caption", ids)).toEqual([]);
    });

    it("uses the role given", () => {
        expect(
            sentencesFromSpans(
                [{ kind: "text", text: "A caption." }],
                "caption",
                (k) => `C${k}`,
            )[0],
        ).toEqual({ id: "C0", role: "caption", spans: [{ kind: "text", text: "A caption." }] });
    });
});
