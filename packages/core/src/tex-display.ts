/**
 * TeX drawn with ordinary fonts: runs of text that are italic (variables) or upright (numbers,
 * operators, function names), with Unicode for symbols, accents and, where Unicode has them,
 * subscripts and superscripts. Scripts Unicode can't write are kept as `script` runs for the view
 * to set smaller. It's for reading along, not typesetting, and never throws.
 */

export type MathRun = { text: string; italic: boolean; script: "sub" | "sup" | null };

const GREEK: Record<string, string> = {
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    epsilon: "ϵ",
    varepsilon: "ε",
    zeta: "ζ",
    eta: "η",
    theta: "θ",
    vartheta: "ϑ",
    iota: "ι",
    kappa: "κ",
    lambda: "λ",
    mu: "μ",
    nu: "ν",
    xi: "ξ",
    pi: "π",
    varpi: "ϖ",
    rho: "ρ",
    varrho: "ϱ",
    sigma: "σ",
    varsigma: "ς",
    tau: "τ",
    upsilon: "υ",
    phi: "ϕ",
    varphi: "φ",
    chi: "χ",
    psi: "ψ",
    omega: "ω",
    Gamma: "Γ",
    Delta: "Δ",
    Theta: "Θ",
    Lambda: "Λ",
    Xi: "Ξ",
    Pi: "Π",
    Sigma: "Σ",
    Upsilon: "Υ",
    Phi: "Φ",
    Psi: "Ψ",
    Omega: "Ω",
};

const SYMBOLS: Record<string, string> = {
    times: "×",
    cdot: "·",
    cdotp: "·",
    leq: "≤",
    le: "≤",
    leqslant: "≤",
    geq: "≥",
    ge: "≥",
    geqslant: "≥",
    neq: "≠",
    ne: "≠",
    approx: "≈",
    lessapprox: "⪅",
    sim: "∼",
    simeq: "≃",
    equiv: "≡",
    propto: "∝",
    in: "∈",
    notin: "∉",
    subset: "⊂",
    subseteq: "⊆",
    supset: "⊃",
    cup: "∪",
    cap: "∩",
    bigcup: "⋃",
    bigcap: "⋂",
    to: "→",
    rightarrow: "→",
    leftarrow: "←",
    gets: "←",
    mapsto: "↦",
    Rightarrow: "⇒",
    implies: "⇒",
    Leftarrow: "⇐",
    iff: "⇔",
    Leftrightarrow: "⇔",
    leftrightarrow: "↔",
    pm: "±",
    mp: "∓",
    circ: "∘",
    otimes: "⊗",
    odot: "⊙",
    oplus: "⊕",
    nabla: "∇",
    partial: "∂",
    infty: "∞",
    sum: "∑",
    prod: "∏",
    int: "∫",
    oint: "∮",
    top: "⊤",
    bot: "⊥",
    prime: "′",
    ell: "ℓ",
    dots: "…",
    ldots: "…",
    dotsc: "…",
    dotsb: "⋯",
    cdots: "⋯",
    vdots: "⋮",
    ddots: "⋱",
    mid: "∣",
    parallel: "‖",
    star: "⋆",
    ast: "∗",
    dagger: "†",
    ll: "≪",
    gg: "≫",
    triangleq: "≜",
    coloneqq: "≔",
    eqqcolon: "≕",
    triangle: "△",
    Box: "□",
    lceil: "⌈",
    rceil: "⌉",
    lfloor: "⌊",
    rfloor: "⌋",
    langle: "⟨",
    rangle: "⟩",
    forall: "∀",
    exists: "∃",
    emptyset: "∅",
    varnothing: "∅",
    neg: "¬",
    lnot: "¬",
    wedge: "∧",
    land: "∧",
    vee: "∨",
    lor: "∨",
    backslash: "\\",
    setminus: "∖",
    hbar: "ℏ",
    Re: "ℜ",
    Im: "ℑ",
    aleph: "ℵ",
    lvert: "|",
    rvert: "|",
    vert: "|",
    Vert: "‖",
    lVert: "‖",
    rVert: "‖",
    sharp: "♯",
    flat: "♭",
    checkmark: "✓",
};

const FUNCTIONS = new Set([
    "log",
    "ln",
    "lg",
    "exp",
    "sin",
    "cos",
    "tan",
    "tanh",
    "sinh",
    "cosh",
    "arcsin",
    "arccos",
    "arctan",
    "max",
    "min",
    "lim",
    "limsup",
    "liminf",
    "sup",
    "inf",
    "det",
    "dim",
    "ker",
    "deg",
    "gcd",
    "arg",
    "argmin",
    "argmax",
    "Pr",
    "softmax",
    "diag",
    "tr",
    "rank",
    "sgn",
    "mod",
]);

/** Commands that set their argument upright as plain text. */
const UPRIGHT_TEXT = new Set([
    "text",
    "textrm",
    "textnormal",
    "mbox",
    "textbf",
    "textit",
    "textsc",
    "texttt",
    "textsf",
    "operatorname",
    "mathrm",
    "mathsf",
    "mathtt",
    "mathbf",
    "bm",
    "boldsymbol",
    "mathit",
    "emph",
]);

/** Commands with no visible effect here; their argument (if any) is kept. */
const DROP = new Set([
    "left",
    "right",
    "middle",
    "big",
    "Big",
    "bigg",
    "Bigg",
    "bigl",
    "bigr",
    "Bigl",
    "Bigr",
    "biggl",
    "biggr",
    "limits",
    "nolimits",
    "displaystyle",
    "textstyle",
    "scriptstyle",
    "small",
    "normalsize",
    "large",
    "cal",
    "rm",
    "bf",
    "it",
    "nonumber",
    "notag",
    "label",
    "lx",
    "hfill",
    "allowbreak",
]);

const ACCENTS: Record<string, string> = {
    hat: "̂",
    widehat: "̂",
    bar: "̄",
    overline: "̅",
    tilde: "̃",
    widetilde: "̃",
    dot: "̇",
    ddot: "̈",
    vec: "⃗",
    check: "̌",
    breve: "̆",
    acute: "́",
    grave: "̀",
};

const SUB: Record<string, string> = {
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
    "-": "₋",
    "−": "₋",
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

const SUP: Record<string, string> = {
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
    "-": "⁻",
    "−": "⁻",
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
    A: "ᴬ",
    B: "ᴮ",
    D: "ᴰ",
    E: "ᴱ",
    G: "ᴳ",
    H: "ᴴ",
    I: "ᴵ",
    J: "ᴶ",
    K: "ᴷ",
    L: "ᴸ",
    M: "ᴹ",
    N: "ᴺ",
    O: "ᴼ",
    P: "ᴾ",
    R: "ᴿ",
    T: "ᵀ",
    U: "ᵁ",
    V: "ⱽ",
    W: "ᵂ",
    "⊤": "ᵀ",
    "′": "′",
    "*": "*",
    "∗": "*",
    β: "ᵝ",
    γ: "ᵞ",
    δ: "ᵟ",
    θ: "ᶿ",
    φ: "ᵠ",
    ϕ: "ᵠ",
    χ: "ᵡ",
};

const DOUBLE_STRUCK: Record<string, string> = {
    R: "ℝ",
    N: "ℕ",
    Z: "ℤ",
    Q: "ℚ",
    C: "ℂ",
    P: "ℙ",
    H: "ℍ",
    "1": "𝟙",
};

const SCRIPT_CAPITALS: Record<string, string> = {
    B: "ℬ",
    E: "ℰ",
    F: "ℱ",
    H: "ℋ",
    I: "ℐ",
    L: "ℒ",
    M: "ℳ",
    R: "ℛ",
};

/** Relations and binary operators get a hair space either side, as the design sets "=". */
const SPACED = new Set([..."=<>≤≥≠≈∼∝∈∉⊂⊆→←↦⇒⇔±×≜≔≕≪≫≡≃"]);
const HAIR = "\u200a";

type Token = { kind: "command"; name: string } | { kind: "char"; value: string };

function tokenize(tex: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    while (i < tex.length) {
        const char = tex[i] ?? "";
        if (char === "\\") {
            const word = /^[a-zA-Z]+/.exec(tex.slice(i + 1));
            if (word !== null) {
                tokens.push({ kind: "command", name: word[0] });
                i += 1 + word[0].length;
                // "\lx@..." is arXiv's own markup; drop the rest of its name.
                if (tex[i] === "@") while (i < tex.length && /[@a-zA-Z]/.test(tex[i] ?? "")) i += 1;
            } else {
                tokens.push({ kind: "command", name: tex[i + 1] ?? "" });
                i += 2;
            }
            continue;
        }
        if (char === "%") {
            while (i < tex.length && tex[i] !== "\n") i += 1;
            continue;
        }
        tokens.push({ kind: "char", value: char });
        i += 1;
    }
    return tokens;
}

class Parser {
    private at = 0;
    private readonly tokens: Token[];

    constructor(tokens: Token[]) {
        this.tokens = tokens;
    }

    parseAll(): MathRun[] {
        return this.group(null);
    }

    private peek(): Token | undefined {
        return this.tokens[this.at];
    }

    private next(): Token | undefined {
        const token = this.tokens[this.at];
        this.at += 1;
        return token;
    }

    /** Runs until the closing token (a "}" for braces, null for the end). */
    private group(close: "}" | "]" | null): MathRun[] {
        let runs: MathRun[] = [];
        let numerator: MathRun[] | null = null;
        while (this.at < this.tokens.length) {
            const token = this.peek();
            if (token?.kind === "char" && close !== null && token.value === close) {
                this.next();
                break;
            }
            if (token?.kind === "command" && (token.name === "over" || token.name === "choose")) {
                this.next();
                numerator = runs;
                runs = [];
                continue;
            }
            if (token?.kind === "command" && token.name === "end") {
                if (close === null) {
                    this.next();
                    this.rawArgument();
                    continue;
                }
                break;
            }
            runs.push(...this.atom());
        }
        return numerator === null ? runs : fraction(numerator, runs);
    }

    /** One argument: a braced group or a single token. */
    private argument(): MathRun[] {
        const token = this.peek();
        if (token === undefined) return [];
        if (token.kind === "char" && token.value === "{") {
            this.next();
            return this.group("}");
        }
        if (token.kind === "char" && /\s/.test(token.value)) {
            this.next();
            return this.argument();
        }
        return this.atom();
    }

    /** A braced argument read as plain text, for environment names and lengths. */
    private rawArgument(): string {
        const token = this.peek();
        if (!(token?.kind === "char" && (token.value === "{" || token.value === "["))) return "";
        const close = token.value === "{" ? "}" : "]";
        this.next();
        let depth = 0;
        let text = "";
        while (this.at < this.tokens.length) {
            const inner = this.next();
            if (inner === undefined) break;
            if (inner.kind === "char" && inner.value === close && depth === 0) break;
            if (inner.kind === "char" && inner.value === "{") depth += 1;
            if (inner.kind === "char" && inner.value === "}") depth -= 1;
            text += inner.kind === "char" ? inner.value : `\\${inner.name}`;
        }
        return text;
    }

    private atom(): MathRun[] {
        const token = this.next();
        if (token === undefined) return [];
        if (token.kind === "char") return this.char(token.value);
        return this.command(token.name);
    }

    private char(value: string): MathRun[] {
        if (value === "{") return this.group("}");
        if (value === "}") return [];
        if (value === "^" || value === "_") {
            return script(this.argument(), value === "^" ? "sup" : "sub");
        }
        if (value === "&") return [upright("  ")];
        if (value === "~") return [upright(" ")];
        if (/\s/.test(value)) return [];
        if (value === "'") return [upright("′")];
        if (value === "-") return [upright("−")];
        if (/[a-zA-Z]/.test(value)) return [italic(value)];
        return [upright(value)];
    }

    private command(name: string): MathRun[] {
        if (name === "") return [];
        if (name in GREEK) return [upright(GREEK[name] ?? "")];
        if (name in SYMBOLS) return [upright(SYMBOLS[name] ?? "")];
        if (FUNCTIONS.has(name))
            return [
                upright(name === "argmin" || name === "argmax" ? `arg ${name.slice(3)}` : name),
                upright(HAIR),
            ];
        if (UPRIGHT_TEXT.has(name))
            return this.argument().map((run) => ({ ...run, italic: false }));
        if (name in ACCENTS) return accent(this.argument(), ACCENTS[name] ?? "");
        if (DROP.has(name)) {
            if (name === "left" || name === "right" || name === "middle") {
                const delimiter = this.peek();
                if (delimiter?.kind === "char" && delimiter.value === ".") this.next();
            }
            if (name === "label") this.rawArgument();
            return [];
        }
        switch (name) {
            case "frac":
            case "dfrac":
            case "tfrac":
            case "nicefrac":
            case "cfrac": {
                const top = this.argument();
                return fraction(top, this.argument());
            }
            case "binom": {
                const top = this.argument();
                const bottom = this.argument();
                return [upright("("), ...top, upright(" choose "), ...bottom, upright(")")];
            }
            case "sqrt": {
                const index = this.peek();
                let root = "√";
                if (index?.kind === "char" && index.value === "[") {
                    const degree = this.rawArgument();
                    root = degree === "3" ? "∛" : degree === "4" ? "∜" : `${degree}√`;
                }
                const body = this.argument();
                return [upright(root), ...(isAtomic(body) ? body : wrap(body))];
            }
            case "mathbb":
            case "mathbbm":
            case "mathds":
                return this.argument().map((run) => ({
                    ...run,
                    italic: false,
                    text: [...run.text].map((char) => DOUBLE_STRUCK[char] ?? char).join(""),
                }));
            case "mathcal":
            case "mathscr":
                return this.argument().map((run) => ({
                    ...run,
                    italic: false,
                    text: [...run.text].map(scriptCapital).join(""),
                }));
            case "mathfrak":
                return this.argument().map((run) => ({ ...run, italic: false }));
            case "underbrace":
            case "overbrace":
            case "underline":
            case "cancel":
            case "boxed":
            case "mathring":
                return this.argument();
            case "vphantom":
            case "hphantom":
            case "phantom":
            case "ref":
            case "eqref":
            case "tag":
                this.argument();
                return [];
            case "begin": {
                const environment = this.rawArgument();
                // Column specs such as "{cc}" or "[]{c}" follow arrays and tabulars.
                if (/array|tabular/.test(environment)) {
                    while (
                        this.peek()?.kind === "char" &&
                        ["[", "{"].includes((this.peek() as { value: string }).value)
                    )
                        this.rawArgument();
                }
                return [];
            }
            case "end":
                this.rawArgument();
                return [];
            case "hskip":
            case "kern":
            case "mkern":
            case "mskip":
            case "hspace":
                this.skipLength();
                return [upright(HAIR)];
            case ",":
            case ":":
            case ";":
            case ">":
                return [upright(HAIR)];
            case "!":
                return [];
            case " ":
            case "quad":
            case "qquad":
                return [upright(name === "qquad" ? "  " : " ")];
            case "\\":
            case "cr":
                if (
                    this.peek()?.kind === "char" &&
                    (this.peek() as { value: string }).value === "["
                )
                    this.rawArgument();
                return [upright("; ")];
            case "{":
            case "}":
            case "%":
            case "#":
            case "_":
            case "&":
            case "$":
                return [upright(name)];
            case "|":
                return [upright("‖")];
            case "not": {
                const next = this.atom();
                return next.map((run) => ({ ...run, text: `${run.text}̸` }));
            }
            default:
                return [upright(name)];
        }
    }

    private skipLength(): void {
        const token = this.peek();
        if (token?.kind === "char" && token.value === "{") {
            this.rawArgument();
            return;
        }
        while (this.peek()?.kind === "char") {
            const value = (this.peek() as { value: string }).value;
            if (!/[0-9.\-a-z ]/.test(value)) break;
            this.next();
        }
    }
}

function upright(text: string): MathRun {
    return { text, italic: false, script: null };
}

function italic(text: string): MathRun {
    return { text, italic: true, script: null };
}

function plain(runs: readonly MathRun[]): string {
    return runs.map((run) => run.text).join("");
}

function isAtomic(runs: readonly MathRun[]): boolean {
    const scripts = new Set([...Object.values(SUB), ...Object.values(SUP)]);
    const text = [...plain(runs).replace(/[\u200a\s\u0300-\u036f\u20d7]/g, "")];
    const base = text.filter((char) => !scripts.has(char));
    return base.length <= 1 || /^[0-9.]+$/.test(base.join(""));
}

function wrap(runs: readonly MathRun[]): MathRun[] {
    return [upright("("), ...runs, upright(")")];
}

/** "a/b", with brackets around a side that has more than one term. */
function fraction(top: readonly MathRun[], bottom: readonly MathRun[]): MathRun[] {
    const side = (runs: readonly MathRun[]) =>
        /[+−=,<>\s\u200a]/.test(plain(runs).trim()) && !isAtomic(runs) ? wrap(runs) : [...runs];
    return [...side(top), upright("/"), ...side(bottom)];
}

function accent(runs: readonly MathRun[], mark: string): MathRun[] {
    if (runs.length === 0) return [];
    if (isAtomic(runs)) {
        const last = runs[runs.length - 1] as MathRun;
        return [...runs.slice(0, -1), { ...last, text: `${last.text}${mark}` }];
    }
    return [...runs];
}

function scriptCapital(char: string): string {
    const mapped = SCRIPT_CAPITALS[char];
    if (mapped !== undefined) return mapped;
    const code = char.charCodeAt(0);
    // Mathematical script capitals start at U+1D49C.
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
    return char;
}

/** Unicode sub- or superscripts when every character has one; script runs otherwise. */
function script(runs: readonly MathRun[], kind: "sub" | "sup"): MathRun[] {
    const map = kind === "sub" ? SUB : SUP;
    const text = plain(runs).replace(/[\u200a\s]/g, "");
    if (text === "") return [];
    const chars = [...text];
    if (chars.every((char) => map[char] !== undefined)) {
        return [upright(chars.map((char) => map[char]).join(""))];
    }
    return runs
        .filter((run) => run.text.trim() !== "")
        .map((run) => ({ ...run, text: run.text.replace(/\u200a/g, ""), script: kind }));
}

function spaced(runs: readonly MathRun[]): MathRun[] {
    return runs.map((run) =>
        run.script === null && !run.italic && SPACED.has(run.text)
            ? { ...run, text: `${HAIR}${run.text}${HAIR}` }
            : run,
    );
}

function merge(runs: readonly MathRun[]): MathRun[] {
    const out: MathRun[] = [];
    for (const run of runs) {
        if (run.text === "") continue;
        const last = out[out.length - 1];
        if (last !== undefined && last.italic === run.italic && last.script === run.script) {
            last.text += run.text;
        } else {
            out.push({ ...run });
        }
    }
    const first = out[0];
    if (first !== undefined) first.text = first.text.replace(/^[\s\u200a]+/, "");
    const end = out[out.length - 1];
    if (end !== undefined) end.text = end.text.replace(/[\s\u200a;]+$/, "");
    return out
        .filter((run) => run.text !== "")
        .map((run) => ({
            ...run,
            text: run.text.replace(/ {3,}/g, "  "),
        }));
}

export function texToRuns(tex: string): MathRun[] {
    try {
        return merge(spaced(new Parser(tokenize(tex)).parseAll()));
    } catch {
        return [upright(tex)];
    }
}

/** True when the TeX draws well on one line: no arrays, environments or line breaks. */
export function isSimpleTex(tex: string): boolean {
    return !/\\begin|\\\\|\\(?:underbrace|overbrace|substack|cases|matrix)/.test(tex);
}

/** The runs as plain text, for accessibility labels and quotes. */
export function texToText(tex: string): string {
    return texToRuns(tex)
        .map((run) => run.text)
        .join("");
}

/** The smallest a displayed equation is set to fit the page before it scrolls instead. */
export const MIN_DISPLAY_SCALE = 0.8;

/**
 * How a displayed equation that's `content` wide sits in a `frame` wide column: as it is, scaled
 * down a little to fit, or at full size scrolling sideways when fitting would make it too small.
 */
export function displayFit(content: number, frame: number): { scale: number; scrolls: boolean } {
    if (content <= frame || content <= 0 || frame <= 0) return { scale: 1, scrolls: false };
    const scale = frame / content;
    if (scale >= MIN_DISPLAY_SCALE) return { scale, scrolls: false };
    return { scale: 1, scrolls: true };
}
