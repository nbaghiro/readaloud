import { type Element, collapse, elementChildren, textContent } from "./dom.ts";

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

const SUBSCRIPTS: Record<string, string> = {
    "0": "₀",
    "1": "₁",
    "2": "₂",
    "3": "₃",
    "4": "₄",
    "5": "₅",
    "6": "₆",
    "7": "₇",
    "8": "₈",
    "9": "₉",
    "+": "₊",
    "−": "₋",
    "-": "₋",
    "=": "₌",
    "(": "₍",
    ")": "₎",
    a: "ₐ",
    e: "ₑ",
    h: "ₕ",
    i: "ᵢ",
    j: "ⱼ",
    k: "ₖ",
    l: "ₗ",
    m: "ₘ",
    n: "ₙ",
    o: "ₒ",
    p: "ₚ",
    r: "ᵣ",
    s: "ₛ",
    t: "ₜ",
    u: "ᵤ",
    v: "ᵥ",
    x: "ₓ",
    β: "ᵦ",
    γ: "ᵧ",
    ρ: "ᵨ",
    φ: "ᵩ",
    χ: "ᵪ",
};

const SUPERSCRIPTS: Record<string, string> = {
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
    "+": "⁺",
    "−": "⁻",
    "-": "⁻",
    "=": "⁼",
    "(": "⁽",
    ")": "⁾",
    a: "ᵃ",
    b: "ᵇ",
    c: "ᶜ",
    d: "ᵈ",
    e: "ᵉ",
    f: "ᶠ",
    g: "ᵍ",
    h: "ʰ",
    i: "ⁱ",
    j: "ʲ",
    k: "ᵏ",
    l: "ˡ",
    m: "ᵐ",
    n: "ⁿ",
    o: "ᵒ",
    p: "ᵖ",
    r: "ʳ",
    s: "ˢ",
    t: "ᵗ",
    u: "ᵘ",
    v: "ᵛ",
    w: "ʷ",
    x: "ˣ",
    y: "ʸ",
    z: "ᶻ",
    T: "ᵀ",
    "′": "′",
    "*": "*",
    "⊤": "ᵀ",
};

const ACCENTS: Record<string, string> = {
    "^": "\u0302",
    ˆ: "\u0302",
    "¯": "\u0304",
    "‾": "\u0304",
    "―": "\u0304",
    "~": "\u0303",
    "˜": "\u0303",
    "→": "\u20d7",
    "˙": "\u0307",
};

function script(text: string, table: Record<string, string>, marker: string): string {
    const chars = [...text];
    if (chars.length > 0 && chars.every((c) => table[c] !== undefined)) {
        return chars.map((c) => table[c]).join("");
    }
    return chars.length === 1 ? `${marker}${text}` : `${marker}(${text})`;
}

function grouped(text: string): string {
    return /^[\p{L}\p{N}.]+$/u.test(text) || /^\(.*\)$/.test(text) ? text : `(${text})`;
}

function presentation(element: Element): string {
    const kids = elementChildren(element);
    const part = (i: number) => (kids[i] === undefined ? "" : presentation(kids[i]));
    switch (element.name) {
        case "annotation":
        case "annotation-xml":
        case "mphantom":
            return "";
        case "mi":
        case "mn":
        case "mo":
        case "mtext":
        case "ms":
            return plainMathLetters(textContent(element));
        case "mspace":
            return " ";
        case "msub":
            return part(0) + script(part(1), SUBSCRIPTS, "_");
        case "msup":
            return part(0) + script(part(1), SUPERSCRIPTS, "^");
        case "msubsup":
            return part(0) + script(part(1), SUBSCRIPTS, "_") + script(part(2), SUPERSCRIPTS, "^");
        case "munder":
            return part(0) + script(part(1), SUBSCRIPTS, "_");
        case "munderover":
            return part(0) + script(part(1), SUBSCRIPTS, "_") + script(part(2), SUPERSCRIPTS, "^");
        case "mover": {
            const base = part(0);
            const accent = ACCENTS[part(1).trim()];
            if (accent !== undefined && [...base].length === 1) return base + accent;
            return base + script(part(1), SUPERSCRIPTS, "^");
        }
        case "mfrac":
            return `${grouped(part(0))}/${grouped(part(1))}`;
        case "msqrt": {
            const inner = kids.map(presentation).join("");
            return `√${grouped(inner)}`;
        }
        case "mroot":
            return `${script(part(1), SUPERSCRIPTS, "^")}√${grouped(part(0))}`;
        case "mtr":
            return kids.map(presentation).join(" ");
        case "mtable":
            return kids.map(presentation).join("; ");
        default:
            return kids.map(presentation).join("");
    }
}

/** The maths as Unicode text from the MathML, with scripts as Unicode where they exist: "mₜ₋₁". */
export function mathText(math: Element): string {
    return presentation(math).replace(/\s+/g, " ").trim();
}
