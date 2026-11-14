import { describe, expect, it } from "vitest";
import { parseHtml } from "./dom.ts";
import { type InlineContext, inlineSpans, plainText, spokenCitation, tidySpans } from "./inline.ts";

function spans(html: string, footnotes: string[] = []) {
    const context: InlineContext = {
        referenceIds: new Map([
            ["bib.bib1", "R1"],
            ["bib.bib2", "R2"],
        ]),
        addFootnote: (mark) => {
            footnotes.push(mark);
            return `F${footnotes.length}`;
        },
    };
    const root = parseHtml(`<p>${html}</p>`)[0];
    return inlineSpans(root?.children ?? [], context);
}

describe("spokenCitation", () => {
    it("reads numbered citations", () => {
        expect(spokenCitation("[14]")).toBe("reference 14");
        expect(spokenCitation("[5, 2, 35]")).toBe("references 5, 2 and 35");
        expect(spokenCitation("[3–5]")).toBe("references 3 to 5");
    });

    it("reads author-year citations", () => {
        expect(spokenCitation("(Arora & Lin, 2023)")).toBe("Arora and Lin, 2023");
        expect(spokenCitation("(Smith et al., 2020; Kalman, 1960)")).toBe(
            "Smith and colleagues, 2020; Kalman, 1960",
        );
    });

    it("takes brackets off only as a pair", () => {
        expect(spokenCitation("(2021)")).toBe("2021");
        expect(spokenCitation("Lieber et al. (2021)")).toBe("Lieber and colleagues (2021)");
    });
});

describe("inlineSpans", () => {
    it("keeps text, emphasis, code and links, folding whitespace", () => {
        expect(
            spans(
                'A  <em class="ltx_emph">new</em> <span class="ltx_font_bold">idea</span> in <code>f(x)</code>, see <a href="https://example.org">this</a>.',
            ),
        ).toEqual([
            { kind: "text", text: "A " },
            { kind: "emphasis", text: "new", style: "italic" },
            { kind: "text", text: " " },
            { kind: "emphasis", text: "idea", style: "bold" },
            { kind: "text", text: " in " },
            { kind: "code", text: "f(x)" },
            { kind: "text", text: ", see " },
            { kind: "link", text: "this", href: "https://example.org" },
            { kind: "text", text: "." },
        ]);
    });

    it("takes maths from alttext and moves trailing punctuation out of it", () => {
        expect(spans('so <math alttext="\\displaystyle x^{2}."><mi>x</mi></math> Next')).toEqual([
            { kind: "text", text: "so " },
            { kind: "math", tex: "x^{2}" },
            { kind: "text", text: ". Next" },
        ]);
    });

    it("turns citations into citation spans with reference ids", () => {
        expect(
            spans(
                'as shown <cite class="ltx_cite ltx_citemacro_cite">[<a href="#bib.bib1">1</a>, <a href="#bib.bib2">2</a>]</cite>.',
            ),
        ).toEqual([
            { kind: "text", text: "as shown " },
            {
                kind: "citation",
                text: "[1, 2]",
                referenceIds: ["R1", "R2"],
                spoken: "references 1 and 2",
            },
            { kind: "text", text: "." },
        ]);
    });

    it("keeps the names of an author-year cite as text and makes the year the citation", () => {
        expect(
            spans(
                'as suggested by <cite class="ltx_cite ltx_citemacro_cite"><a href="#bib.bib1">Gupta et al. (2022b)</a>; <a href="#bib.bib2">Gupta et al. (2022a)</a></cite>.',
            ),
        ).toEqual([
            { kind: "text", text: "as suggested by Gupta et al. " },
            { kind: "citation", text: "(2022b)", referenceIds: ["R1"], spoken: "2022b" },
            { kind: "text", text: "; Gupta et al. " },
            { kind: "citation", text: "(2022a)", referenceIds: ["R2"], spoken: "2022a" },
            { kind: "text", text: "." },
        ]);
    });

    it("keeps the names of a numbered textual cite as text and makes the number the citation", () => {
        expect(
            spans(
                'of <cite class="ltx_cite ltx_citemacro_citet"><a href="#bib.bib1">Sohl-Dickstein et al. [53]</a></cite>, and <cite class="ltx_cite ltx_citemacro_citet"><a href="#bib.bib2">Dao et al. [5, Theorem 1]</a></cite>.',
            ),
        ).toEqual([
            { kind: "text", text: "of Sohl-Dickstein et al. " },
            { kind: "citation", text: "[53]", referenceIds: ["R1"], spoken: "reference 53" },
            { kind: "text", text: ", and Dao et al. " },
            {
                kind: "citation",
                text: "[5, Theorem 1]",
                referenceIds: ["R2"],
                spoken: "reference 5, Theorem 1",
            },
            { kind: "text", text: "." },
        ]);
    });

    it("records a footnote and leaves a marker", () => {
        const footnotes: string[] = [];
        expect(
            spans(
                'gradients<span class="ltx_note ltx_role_footnote"><sup class="ltx_note_mark">1</sup><span class="ltx_note_outer"><span class="ltx_note_content"><sup class="ltx_note_mark">1</sup><span class="ltx_tag ltx_tag_note">1</span>A note.</span></span></span>.',
                footnotes,
            ),
        ).toEqual([
            { kind: "text", text: "gradients" },
            { kind: "footnoteMark", mark: "1", footnoteId: "F1" },
            { kind: "text", text: "." },
        ]);
        expect(footnotes).toEqual(["1"]);
    });

    it("drops font switches LaTeXML left in the text, except in code", () => {
        expect(spans("Step \\small2 runs")).toEqual([{ kind: "text", text: "Step 2 runs" }]);
        expect(spans("<code>\\small</code>")).toEqual([{ kind: "code", text: "\\small" }]);
    });

    it("drops LaTeXML errors, tags and author notes", () => {
        expect(
            spans(
                'Text<span class="ltx_ERROR">\\xspace</span> <span class="ltx_tag">3</span>here.',
            ),
        ).toEqual([{ kind: "text", text: "Text here." }]);
    });
});

describe("tidySpans and plainText", () => {
    it("merges neighbours and trims the ends", () => {
        expect(
            tidySpans([
                { kind: "text", text: "  a " },
                { kind: "text", text: " b" },
                { kind: "emphasis", text: " c ", style: "italic" },
                { kind: "text", text: "  " },
            ]),
        ).toEqual([
            { kind: "text", text: "a b " },
            { kind: "emphasis", text: "c", style: "italic" },
        ]);
    });

    it("gives the shown text with maths as TeX", () => {
        expect(
            plainText([
                { kind: "text", text: "Cost " },
                { kind: "math", tex: "O(n)" },
            ]),
        ).toBe("Cost O(n)");
    });
});
