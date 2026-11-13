import { type Element, collapse, textContent } from "./dom.ts";

/**
 * LaTeXML's <math> elements. `alttext` holds the TeX; the MathML inside is the same maths as
 * Unicode, which is what an algorithm line shows since its lines are plain strings.
 */

const LEADING_STYLE = /^(?:\s*\\(?:displaystyle|textstyle|scriptstyle)\b)+/;
const TRAILING_PUNCTUATION = /(?:\\[,;!]|\\quad|\\qquad|\s|~)*([.,;:])\s*$/;

/** The TeX of a <math> element, and any sentence punctuation the author typed inside it. */
export function mathTex(math: Element): { tex: string; after: string } {
    let tex = (math.attribs["alttext"] ?? collapse(mathText(math))).trim();
    tex = tex.replace(LEADING_STYLE, "").trim();
    let after = "";
    const match = TRAILING_PUNCTUATION.exec(tex);
    if (match?.[1] !== undefined && !/\\$/.test(tex.slice(0, match.index))) {
        after = match[1];
        tex = tex.slice(0, match.index).trim();
    }
    return { tex, after };
}

/** Mathematical alphanumerics (𝑨, 𝐱, 𝙱) as the plain letters and digits they style. */
export function plainMathLetters(text: string): string {
    let out = "";
    for (const char of text) {
        const cp = char.codePointAt(0) ?? 0;
        if (cp >= 0x1d400 && cp <= 0x1d6a3) {
            const offset = (cp - 0x1d400) % 52;
            out += String.fromCharCode(offset < 26 ? 65 + offset : 97 + offset - 26);
        } else if (cp >= 0x1d7ce && cp <= 0x1d7ff) {
            out += String((cp - 0x1d7ce) % 10);
        } else if (cp === 0x2061 || cp === 0x2062 || cp === 0x2063 || cp === 0x200b) {
            out += "";
        } else {
            out += char;
        }
    }
    return out;
}

/** The maths as Unicode text, from the MathML, without the TeX annotation. */
export function mathText(math: Element): string {
    return plainMathLetters(
        textContent(math, (e) => e.name === "annotation" || e.name === "annotation-xml"),
    );
}
