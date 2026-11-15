import { describe, expect, it } from "vitest";
import { displayFit, isSimpleTex, MIN_DISPLAY_SCALE, texToRuns, texToText } from "./tex-display.ts";

describe("texToRuns", () => {
    it("sets variables italic and numbers upright", () => {
        expect(texToRuns("N=6")).toEqual([
            { text: "N", italic: true, script: null },
            { text: "\u200a=\u200a6", italic: false, script: null },
        ]);
    });

    it("writes subscripts and superscripts in Unicode when it can", () => {
        expect(texToText("x_{t-1}")).toBe("xₜ₋₁");
        expect(texToText("W^\\top")).toBe("Wᵀ");
        expect(texToText("g^{2}_{i}")).toBe("g²ᵢ");
    });

    it("keeps scripts Unicode lacks as script runs", () => {
        const runs = texToRuns("K_b");
        expect(runs[1]).toEqual({ text: "b", italic: true, script: "sub" });
    });

    it("draws the design's equation", () => {
        expect(texToText("\\mathrm{softmax}(QK_b^\\top/\\sqrt{d})V_b")).toBe("softmax(QKbᵀ/√d)Vb");
    });

    it("writes fractions inline, bracketing sides with more than one term", () => {
        expect(texToText("\\frac{1}{2}")).toBe("1/2");
        expect(texToText("\\frac{a+b}{c}")).toBe("(a+b)/c");
        expect(texToText("{D^{2}\\over 2}")).toBe("D²/2");
    });

    it("maps symbols, blackboard and script letters, and accents", () => {
        expect(texToText("\\theta\\in\\mathbb{R}^{d}")).toBe("θ\u200a∈\u200aℝᵈ");
        expect(texToText("\\mathcal{O}(n^2)")).toBe("𝒪(n²)");
        expect(texToText("\\hat{m}_t")).toBe("m̂ₜ");
    });

    it("sets function names apart from what follows", () => {
        expect(texToText("\\log p")).toBe("log\u200ap");
    });

    it("drops sizing and spacing commands", () => {
        expect(texToText("\\left[x\\right]")).toBe("[x]");
        expect(texToText("a\\,b")).toBe("a\u200ab");
    });

    it("never throws on broken TeX", () => {
        expect(() => texToRuns("\\frac{")).not.toThrow();
        expect(() => texToRuns("}{^_")).not.toThrow();
    });
});

describe("isSimpleTex", () => {
    it("rejects environments and line breaks", () => {
        expect(isSimpleTex("x^2")).toBe(true);
        expect(isSimpleTex("\\begin{array}{c} a \\\\ b \\end{array}")).toBe(false);
    });
});

describe("displayFit", () => {
    it("leaves an equation that fits as it is", () => {
        expect(displayFit(200, 300)).toEqual({ scale: 1, scrolls: false });
        expect(displayFit(300, 0)).toEqual({ scale: 1, scrolls: false });
    });

    it("scales a slightly wide equation down to fit", () => {
        expect(displayFit(330, 300)).toEqual({ scale: 300 / 330, scrolls: false });
    });

    it("scrolls a much wider equation at full size", () => {
        expect(displayFit(300 / (MIN_DISPLAY_SCALE - 0.01), 300)).toEqual({
            scale: 1,
            scrolls: true,
        });
    });
});
