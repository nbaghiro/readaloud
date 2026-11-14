import { describe, expect, it } from "vitest";
import { texToSpeech, unreadableEquation } from "./tex-speech.ts";

const cases = (rows: [string, string][]) => {
    for (const [tex, words] of rows) {
        it(`reads ${tex}`, () => {
            expect(texToSpeech(tex)).toBe(words);
        });
    }
};

describe("texToSpeech", () => {
    it("reads the design's example", () => {
        expect(texToSpeech("softmax(QK_b^\\top/\\sqrt{d})V_b")).toBe(
            "softmax of Q K sub b transpose, over the square root of d, times V sub b",
        );
    });

    describe("Greek letters", () => {
        cases([
            ["\\alpha", "alpha"],
            ["\\varepsilon", "epsilon"],
            ["\\Delta", "capital delta"],
            ["\\theta_t", "theta sub t"],
            ["α+β", "alpha plus beta"],
        ]);
    });

    describe("subscripts and superscripts", () => {
        cases([
            ["x_i", "x sub i"],
            ["x^2", "x squared"],
            ["x^3", "x cubed"],
            ["x^n", "x to the n"],
            ["x_{t-1}", "x sub t minus 1"],
            ["W^\\top", "W transpose"],
            ["K^T", "K transpose"],
            ["x^{-1}", "x inverse"],
            ["\\hat{x}", "x hat"],
            ["\\bar{x}", "x bar"],
            ["\\overline{\\bm{A}}", "A bar"],
            ["\\tilde{x}", "x tilde"],
            ["x'", "x prime"],
            ["h^{\\prime}(t)", "h prime of t"],
            ["x_i^2", "x sub i squared"],
            ["x^{(i)}", "x super i"],
            ["\\mathbf{x}_{1:T}", "x sub 1 to T"],
            ["e^{-x}+1", "e to the minus x, plus 1"],
            ["x^23", "x squared 3"],
            ["W^{O}", "W super O"],
            ["d_{\\text{model}}", "d sub model"],
            ["x^{\\text{new}}", "x super new"],
            ["\\mathrm{head_{i}}", "head sub i"],
        ]);
    });

    describe("fractions and roots", () => {
        cases([
            ["\\frac{a}{b}", "a over b"],
            ["\\frac{a+b}{c}", "the fraction a plus b, over c"],
            ["\\sqrt{d}", "the square root of d"],
            ["\\sqrt[3]{x}", "the cube root of x"],
            ["\\frac{1}{\\sqrt{d_k}}", "1 over the square root of d sub k"],
        ]);
    });

    describe("sums, products, integrals and limits", () => {
        cases([
            ["\\sum_{i=1}^{n} x_i", "the sum from i equals 1 to n of x sub i"],
            ["\\prod_{t} p_t", "the product over t of p sub t"],
            ["\\int_0^1 f(x)\\,dx", "the integral from 0 to 1 of f of x, d x"],
            ["\\lim_{x \\to 0} f(x)", "the limit as x goes to 0 of f of x"],
            ["\\max_\\theta L(\\theta)", "the max over theta of L of theta"],
            ["\\arg\\min_x f(x)", "the arg min over x of f of x"],
            ["\\operatorname*{arg\\,max}_{y} p(y)", "the arg max over y of p of y"],
            ["\\sum_i a_i = 1", "the sum over i of a sub i equals 1"],
        ]);
    });

    describe("operators and relations", () => {
        cases([
            ["a = b", "a equals b"],
            ["a \\neq b", "a is not equal to b"],
            ["a < b", "a is less than b"],
            ["a \\leq b", "a is less than or equal to b"],
            ["a \\geq b", "a is greater than or equal to b"],
            ["a \\approx b", "a is approximately b"],
            ["x \\sim p", "x is distributed as p"],
            ["y \\propto x", "y is proportional to x"],
            ["x \\in S", "x in S"],
            ["x \\notin S", "x not in S"],
            ["A \\subset B", "A is a subset of B"],
            ["A \\cup B \\cap C", "A union B intersection C"],
            ["f: X \\to Y", "f, X to Y"],
            ["x \\mapsto y", "x maps to y"],
            ["p \\Rightarrow q", "p implies q"],
            ["p \\iff q", "p if and only if q"],
            ["a \\pm b", "a plus or minus b"],
            ["a \\times b", "a times b"],
            ["a \\cdot b", "a times b"],
            ["f \\circ g", "f composed with g"],
            ["A \\otimes B", "A tensor B"],
            ["\\nabla f", "nabla f"],
            ["\\partial x", "partial x"],
            ["n \\to \\infty", "n to infinity"],
            ["\\neg p", "not p"],
            ["5\\times", "5 times"],
            ["2<\\nabla f,\\nabla h>+1", "2 the inner product of nabla f, nabla h, plus 1"],
            ["a<b", "a is less than b"],
        ]);
    });

    describe("named things", () => {
        cases([
            ["\\mathbb{E}[X]", "the expectation of X"],
            [
                "\\mathbb{E}_{x \\sim p}[f(x)]",
                "the expectation over x is distributed as p of f of x",
            ],
            ["\\mathbb{R}^d", "R d"],
            ["W \\in \\mathbb{R}^{d \\times k}", "W in R d by k"],
            ["\\log p(x)", "log of p of x"],
            ["\\exp(x)", "the exponential of x"],
            ["\\sin x", "sine of x"],
            ["\\|x\\|_2", "the 2 norm of x"],
            ["\\|x\\|", "the norm of x"],
            ["|x|", "the absolute value of x"],
            ["\\mathcal{O}(n^2)", "O of n squared"],
            ["O(n^{2}\\cdot d)", "O of n squared times d"],
            ["f(x)", "f of x"],
            ["\\text{softmax}(x)", "softmax of x"],
            ["\\operatorname{diag}(v)", "diag of v"],
            ["\\mathrm{Attention}(Q,K,V)", "Attention of Q, K, V"],
            ["\\mathrm{MultiHead}(Q)", "Multi Head of Q"],
            ["\\mathcal{L}_{\\text{simple}}", "L sub simple"],
            ["\\mathbf{z}=(z_{1},...,z_{n})", "z equals z sub 1 through z sub n"],
            ["2(x+1)", "2 times x plus 1"],
        ]);
    });

    describe("grouping noise", () => {
        cases([
            ["\\left( a \\right)", "a"],
            ["\\displaystyle a\\,b\\;c", "a b c"],
            ["\\mathrm{d}x", "d x"],
            ["\\boldsymbol{\\mu}", "mu"],
            ["a &= b \\\\ c &= d", "a equals b, c equals d"],
            ["\\begin{aligned} a &= b \\end{aligned}", "a equals b"],
            ["x\\label{eq:x}", "x"],
        ]);
    });

    describe("environments", () => {
        it("reads cases", () => {
            expect(
                texToSpeech("f(x)=\\begin{cases}1 & x>0\\\\ 0 & \\text{otherwise}\\end{cases}"),
            ).toBe("f of x equals the cases 1, when x is greater than 0; 0, otherwise");
        });

        it("reads a small matrix by rows and names a big one", () => {
            expect(texToSpeech("A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}")).toBe(
                "A equals the matrix with rows 1, 2; 3, 4",
            );
            expect(texToSpeech("v = \\begin{bmatrix} a \\\\ b \\end{bmatrix}")).toBe(
                "v equals the vector a, b",
            );
            const big =
                "\\begin{pmatrix} 1 & 2 & 3 & 4 \\\\ 5 & 6 & 7 & 8 \\\\ 9 & 10 & 11 & 12 \\end{pmatrix}";
            expect(texToSpeech(big)).toBe("a matrix");
        });

        it("reads a brace's label after the part it names", () => {
            expect(texToSpeech("\\underbrace{D_{KL}(q\\|p)}_{L_T}")).toBe(
                "the KL divergence between q and p, which is L sub T",
            );
        });
    });

    describe("named functions and slices", () => {
        it("applies l and the row functions to their argument", () => {
            expect(texToSpeech("\\ell(x)")).toBe("l of x");
            expect(texToSpeech("\\mathrm{rowmax}(\\mathbf{S}_{:,:j})")).toBe(
                "the row max of S sub all, up to j",
            );
        });

        it("reads KL divergence between its two distributions", () => {
            expect(texToSpeech("D_{KL}(q\\|p)")).toBe("the KL divergence between q and p");
        });
    });

    describe("unreadable input", () => {
        it("falls back to 'an equation', with its number when it has one", () => {
            expect(texToSpeech("\\weirdmacro{x}")).toBe("an equation");
            expect(texToSpeech("\\weirdmacro{x}", { number: "(3)" })).toBe("equation 3");
            expect(texToSpeech("x^{", { number: "(1a)" })).toBe("equation 1a");
            expect(texToSpeech("")).toBe("an equation");
        });

        it("never throws on junk", () => {
            for (const junk of ["}}}", "\\frac{", "^^", "\\left(", "\\begin{cases}", "\\\\\\"]) {
                expect(() => texToSpeech(junk)).not.toThrow();
            }
        });

        it("formats the fallback", () => {
            expect(unreadableEquation(null)).toBe("an equation");
            expect(unreadableEquation("(12)")).toBe("equation 12");
        });
    });

    it("reads styled Unicode letters as plain letters", () => {
        expect(texToSpeech("𝑨h(t)")).toBe("A h of t");
    });
});

describe("ranges, comparisons and placeholders from the demo papers", () => {
    cases([
        ["1,...,T", "1 through T"],
        ["f_{1}(\\theta),...,,f_{T}(\\theta)", "f sub 1 of theta through f sub T of theta"],
        ["x_1, \\ldots, x_n", "x sub 1 through x sub n"],
        ["a, b, \\ldots", "a, b, and so on"],
        ["a+\\cdots+b", "a plus dot dot dot plus b"],
        ["\\beta<<1", "beta is much less than 1"],
        ["p(\\cdot)", "p of dot"],
        ["i^{\\text{th}}", "i-th"],
        ["x\\lessapprox y", "x is at most about y"],
        ["x\\weirdmacro y", "x a symbol y"],
    ]);
});
