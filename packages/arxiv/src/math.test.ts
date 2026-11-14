import { describe, expect, it } from "vitest";
import { parseHtml } from "./dom.ts";
import { mathTex, mathText, plainMathLetters } from "./math.ts";

const math = (html: string) => {
    const element = parseHtml(html)[0];
    if (element === undefined) throw new Error("no element");
    return element;
};

describe("mathTex", () => {
    it("strips display style and moves sentence punctuation out", () => {
        expect(mathTex(math('<math alttext="\\displaystyle a=b,"></math>'))).toEqual({
            tex: "a=b",
            after: ",",
        });
        expect(mathTex(math('<math alttext="x\\,."></math>'))).toEqual({ tex: "x", after: "." });
        expect(mathTex(math('<math alttext="1,2"></math>'))).toEqual({ tex: "1,2", after: "" });
    });

    it("falls back to the MathML text without alttext", () => {
        expect(mathTex(math("<math><mi>x</mi><mo>+</mo><mn>1</mn></math>"))).toEqual({
            tex: "x+1",
            after: "",
        });
    });
});

describe("mathText", () => {
    it("reads the MathML as Unicode without the TeX annotation", () => {
        expect(
            mathText(
                math(
                    '<math><semantics><mrow><mi>𝑨</mi><mo>:</mo><mi>𝙳</mi></mrow><annotation encoding="application/x-tex">\\bm{A}:D</annotation></semantics></math>',
                ),
            ),
        ).toBe("A:D");
    });

    it("writes scripts, accents, roots and fractions as Unicode", () => {
        expect(
            mathText(
                math(
                    "<math><msub><mi>m</mi><mrow><mi>t</mi><mo>−</mo><mn>1</mn></mrow></msub><mo>+</mo><msup><mi>g</mi><mn>2</mn></msup><mo>+</mo><mover><mi>m</mi><mo>^</mo></mover><mo>+</mo><msqrt><mi>v</mi><mo>+</mo><mi>ϵ</mi></msqrt><mo>+</mo><mfrac><mi>M</mi><mrow><mn>4</mn><mi>d</mi></mrow></mfrac><mo>+</mo><msub><mi>B</mi><mi>c</mi></msub></math>",
                ),
            ),
        ).toBe("mₜ₋₁+g²+m\u0302+√(v+ϵ)+M/4d+B_c");
    });

    it("maps styled letters and digits to plain ones", () => {
        expect(plainMathLetters("𝐱𝟏⁢y")).toBe("x1y");
    });
});
