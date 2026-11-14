import { describe, expect, it } from "vitest";
import { documentFromText, pastedTitle } from "./paste.ts";

const now = new Date(2026, 10, 13, 9, 30).getTime();

describe("documentFromText", () => {
    it("takes a first short line as the title and splits paragraphs into sentences", () => {
        const doc = documentFromText(
            "Routing notes\n\nWe route queries. Each sees k blocks.\n\nThat's all.",
            {
                id: "d1",
                now,
            },
        );
        expect(doc.title).toBe("Routing notes");
        expect(doc.source).toEqual({ kind: "paste" });
        expect(doc.sections).toHaveLength(1);
        const blocks = doc.sections[0]?.blocks ?? [];
        expect(blocks).toHaveLength(2);
        expect(blocks[0]).toMatchObject({
            type: "paragraph",
            id: "S1.B1",
            sentences: [{ id: "S1.B1.1" }, { id: "S1.B1.2" }],
        });
    });

    it("dates the title when there's no heading", () => {
        const doc = documentFromText("Just one paragraph. Two sentences.", { id: "d2", now });
        expect(doc.title).toBe("Pasted text, 13 Nov");
        expect(pastedTitle(now)).toBe("Pasted text, 13 Nov");
        expect(doc.sections[0]?.title).toBe("Text");
    });

    it("starts a section at each short line on its own", () => {
        const text = "Title\n\n## Method\n\nWe do this.\n\nResults\n\nIt worked.";
        const doc = documentFromText(text, { id: "d3", title: "Given", now });
        expect(doc.title).toBe("Given");
        expect(doc.sections.map((s) => s.title)).toEqual(["Method", "Results"]);
        expect(doc.sections[1]?.heading.id).toBe("S2.H");
        expect(doc.sections[1]?.blocks[0]?.id).toBe("S2.B1");
    });

    it("keeps a document readable from empty text", () => {
        const doc = documentFromText("", { id: "d4", now });
        expect(doc.sections).toHaveLength(1);
        expect(doc.shortTitle).toBe(doc.title);
    });
});
