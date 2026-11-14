/**
 * TeX in words, for maths read aloud. The TeX comes from arXiv's `alttext`, so it's whatever the
 * authors typed after LaTeXML expanded their macros. Anything this can't read becomes "an
 * equation" (or "equation 3"), never TeX spelled out letter by letter.
 */

type Base =
    | { k: "letter"; v: string; bb?: boolean }
    | { k: "num"; v: string }
    /** A named function or a word from \text. `fn` words take "of" before brackets. */
    | { k: "word"; v: string; fn: boolean }
    | { k: "symbol"; v: string }
    | { k: "op"; v: string }
    | { k: "rel"; v: string }
    /** A comma, semicolon or colon; a colon in a subscript is a range ("x sub 1 to T"). */
    | { k: "punct"; colon?: boolean }
    | { k: "slash" }
    | { k: "open"; v: string }
    | { k: "close"; v: string }
    | { k: "bar"; norm: boolean }
    | { k: "group"; items: Atom[] }
    | { k: "frac"; num: Atom[]; den: Atom[] }
    | { k: "binom"; top: Atom[]; bottom: Atom[] }
    | { k: "sqrt"; index: Atom[] | null; body: Atom[] }
    | { k: "accent"; v: string; prefix: boolean; body: Atom[] }
    | { k: "bigop"; v: string; integral: boolean; limit: boolean }
    | { k: "expect" }
    | { k: "cases"; rows: Atom[][][] }
    | { k: "factorial" }
    /** TeX's infix "\\over"; the sequence around it becomes a fraction. */
    | { k: "over" };

type Atom = Base & { sub?: Atom[]; sup?: Atom[] };

type Token =
    | { t: "cmd"; v: string }
    | { t: "char"; v: string }
    | { t: "num"; v: string }
    | { t: "text"; v: string; op: boolean }
    | { t: "open" }
    | { t: "close" }
    | { t: "sub" }
    | { t: "sup" }
    | { t: "amp" };

class Unreadable extends Error {}

/** The value of every ellipsis symbol, spoken by context in `speak`. */
const DOTS = "dot dot dot";

/** "th" in "i^{th}": the superscript as an ordinal ending, or null. */
function ordinalOf(sup: Atom[] | undefined): string | null {
    const only = sup?.length === 1 ? sup[0] : undefined;
    if (only?.k !== "word" || only.sub || only.sup) return null;
    return /^(?:th|st|nd|rd)$/.test(only.v) ? only.v : null;
}

const GREEK: Record<string, string> = {
    alpha: "alpha",
    beta: "beta",
    gamma: "gamma",
    delta: "delta",
    epsilon: "epsilon",
    varepsilon: "epsilon",
    zeta: "zeta",
    eta: "eta",
    theta: "theta",
    vartheta: "theta",
    iota: "iota",
    kappa: "kappa",
    lambda: "lambda",
    mu: "mu",
    nu: "nu",
    xi: "xi",
    omicron: "omicron",
    pi: "pi",
    varpi: "pi",
    rho: "rho",
    varrho: "rho",
    sigma: "sigma",
    varsigma: "sigma",
    tau: "tau",
    upsilon: "upsilon",
    phi: "phi",
    varphi: "phi",
    chi: "chi",
    psi: "psi",
    omega: "omega",
    Gamma: "capital gamma",
    Delta: "capital delta",
    Theta: "capital theta",
    Lambda: "capital lambda",
    Xi: "capital xi",
    Pi: "capital pi",
    Sigma: "capital sigma",
    Upsilon: "capital upsilon",
    Phi: "capital phi",
    Psi: "capital psi",
    Omega: "capital omega",
    varGamma: "capital gamma",
    varDelta: "capital delta",
    varTheta: "capital theta",
    varLambda: "capital lambda",
    varPhi: "capital phi",
    varPsi: "capital psi",
    varOmega: "capital omega",
};

const UNICODE_GREEK: Record<string, string> = {
    α: "alpha",
    β: "beta",
    γ: "gamma",
    δ: "delta",
    ε: "epsilon",
    ϵ: "epsilon",
    ζ: "zeta",
    η: "eta",
    θ: "theta",
    ι: "iota",
    κ: "kappa",
    λ: "lambda",
    μ: "mu",
    ν: "nu",
    ξ: "xi",
    π: "pi",
    ρ: "rho",
    σ: "sigma",
    τ: "tau",
    φ: "phi",
    ϕ: "phi",
    χ: "chi",
    ψ: "psi",
    ω: "omega",
    Γ: "capital gamma",
    Δ: "capital delta",
    Θ: "capital theta",
    Λ: "capital lambda",
    Π: "capital pi",
    Σ: "capital sigma",
    Φ: "capital phi",
    Ψ: "capital psi",
    Ω: "capital omega",
};

const SYMBOLS: Record<string, string> = {
    infty: "infinity",
    partial: "partial",
    prime: "prime",
    nabla: "nabla",
    ell: "l",
    hbar: "h bar",
    emptyset: "the empty set",
    varnothing: "the empty set",
    ldots: DOTS,
    cdots: DOTS,
    dots: DOTS,
    dotsc: DOTS,
    dotsb: DOTS,
    vdots: DOTS,
    ddots: DOTS,
    top: "transpose",
    intercal: "transpose",
    dagger: "dagger",
    star: "star",
    ast: "star",
    forall: "for all",
    exists: "there exists",
    neg: "not",
    lnot: "not",
    angle: "angle",
    triangle: "triangle",
    circ: "composed with",
    uparrow: "up arrow",
    downarrow: "down arrow",
    Uparrow: "up arrow",
    Downarrow: "down arrow",
    "lx@sectionsign": "section",
    S: "section",
    "%": "percent",
    "&": "and",
    "#": "number",
    $: "dollars",
    _: "underscore",
};

const OPS: Record<string, string> = {
    pm: "plus or minus",
    mp: "minus or plus",
    times: "times",
    cdot: "times",
    otimes: "tensor",
    oplus: "direct sum",
    odot: "element-wise times",
    div: "divided by",
    setminus: "minus",
    cup: "union",
    cap: "intersection",
    wedge: "and",
    land: "and",
    vee: "or",
    lor: "or",
    bmod: "mod",
    mod: "mod",
    oslash: "divided by",
};

const RELS: Record<string, string> = {
    neq: "is not equal to",
    ne: "is not equal to",
    leq: "is less than or equal to",
    le: "is less than or equal to",
    leqslant: "is less than or equal to",
    geq: "is greater than or equal to",
    ge: "is greater than or equal to",
    geqslant: "is greater than or equal to",
    ll: "is much less than",
    gg: "is much greater than",
    lesssim: "is at most about",
    gtrsim: "is at least about",
    lessapprox: "is at most about",
    gtrapprox: "is at least about",
    approx: "is approximately",
    simeq: "is approximately equal to",
    cong: "is congruent to",
    equiv: "is equivalent to",
    sim: "is distributed as",
    propto: "is proportional to",
    in: "in",
    notin: "not in",
    ni: "contains",
    subset: "is a subset of",
    subseteq: "is a subset of or equal to",
    subsetneq: "is a proper subset of",
    supset: "is a superset of",
    supseteq: "is a superset of or equal to",
    to: "to",
    rightarrow: "to",
    longrightarrow: "to",
    mapsto: "maps to",
    longmapsto: "maps to",
    Rightarrow: "implies",
    Longrightarrow: "implies",
    implies: "implies",
    Leftarrow: "is implied by",
    iff: "if and only if",
    Leftrightarrow: "if and only if",
    Longleftrightarrow: "if and only if",
    leftrightarrow: "corresponds to",
    leftarrow: "gets",
    gets: "gets",
    coloneqq: "is defined as",
    eqqcolon: "equals",
    triangleq: "is defined as",
    doteq: "is defined as",
    perp: "is perpendicular to",
    parallel: "is parallel to",
    mid: "given",
    vert: "given",
    prec: "precedes",
    succ: "succeeds",
    preceq: "precedes or equals",
    succeq: "succeeds or equals",
    models: "models",
    vdash: "proves",
};

/** Spoken name and whether brackets after it are its argument ("log of x"). */
const FUNCTIONS: Record<string, string> = {
    KLop: "the KL divergence",
    log: "log",
    ln: "natural log",
    lg: "log",
    exp: "the exponential",
    sin: "sine",
    cos: "cosine",
    tan: "tangent",
    cot: "cotangent",
    sec: "secant",
    csc: "cosecant",
    sinh: "hyperbolic sine",
    cosh: "hyperbolic cosine",
    tanh: "tanh",
    arcsin: "arc sine",
    arccos: "arc cosine",
    arctan: "arc tangent",
    det: "the determinant",
    dim: "the dimension",
    ker: "the kernel",
    deg: "the degree",
    gcd: "the greatest common divisor",
    Pr: "the probability",
    arg: "arg",
    hom: "hom",
    rowmax: "the row max",
    rowsum: "the row sum",
};

const BIG_OPS: Record<string, string> = {
    sum: "the sum",
    prod: "the product",
    coprod: "the coproduct",
    int: "the integral",
    iint: "the double integral",
    iiint: "the triple integral",
    oint: "the contour integral",
    lim: "the limit",
    limsup: "the limit superior",
    liminf: "the limit inferior",
    max: "the max",
    min: "the min",
    sup: "the supremum",
    inf: "the infimum",
    argmax: "the arg max",
    argmin: "the arg min",
    bigcup: "the union",
    bigcap: "the intersection",
    bigoplus: "the direct sum",
    bigotimes: "the tensor product",
    bigvee: "the join",
    bigwedge: "the meet",
};

/** Plain letter runs that are names, not products of letters. */
const KNOWN_WORDS = new Set([
    "rowmax",
    "rowsum",
    "softmax",
    "Softmax",
    "sigmoid",
    "relu",
    "ReLU",
    "GELU",
    "SiLU",
    "tanh",
    "sgn",
    "sign",
    "diag",
    "concat",
    "Concat",
    "Attention",
    "MultiHead",
    "LayerNorm",
    "FFN",
    "MLP",
    "Var",
    "Cov",
    "KL",
    "Tr",
    "tr",
    "rank",
    "log",
    "exp",
    "sin",
    "cos",
    "max",
    "min",
    "argmax",
    "argmin",
    "lim",
    "sup",
    "inf",
]);

const ACCENTS: Record<string, { v: string; prefix: boolean }> = {
    hat: { v: "hat", prefix: false },
    widehat: { v: "hat", prefix: false },
    bar: { v: "bar", prefix: false },
    overline: { v: "bar", prefix: false },
    tilde: { v: "tilde", prefix: false },
    widetilde: { v: "tilde", prefix: false },
    dot: { v: "dot", prefix: false },
    ddot: { v: "double dot", prefix: false },
    check: { v: "check", prefix: false },
    breve: { v: "breve", prefix: false },
    vec: { v: "vector", prefix: true },
    overrightarrow: { v: "vector", prefix: true },
};

/** Commands that only style what follows: the argument is read as it is. */
const FONTS = new Set([
    "mathbf",
    "mathit",
    "mathnormal",
    "boldsymbol",
    "bm",
    "pmb",
    "mathbfit",
    "mathcal",
    "mathscr",
    "mathfrak",
    "underline",
    "cancel",
    "mathring",
    "mathop",
    "mathord",
    "mathbin",
    "mathrel",
    "ensuremath",
    "mbox",
]);

/** Font commands whose letters, two or more, spell a word ("\mathrm{softmax}"). */
const WORD_FONTS = new Set(["mathrm", "mathsf", "mathtt", "mathup", "textrm", "rm"]);

const TEXT_COMMANDS = new Set([
    "text",
    "textrm",
    "textit",
    "textbf",
    "textsf",
    "texttt",
    "textnormal",
    "textup",
    "textsc",
    "textmd",
    "textsl",
    "emph",
    "mbox",
    "hbox",
    "operatorname",
]);

const IGNORED = new Set([
    "left",
    "right",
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
    "Biggl",
    "Biggr",
    "displaystyle",
    "textstyle",
    "scriptstyle",
    "scriptscriptstyle",
    "limits",
    "nolimits",
    "nonumber",
    "notag",
    "quad",
    "qquad",
    ",",
    ";",
    ":",
    "!",
    " ",
    ">",
    "hfill",
    "mathstrut",
    "strut",
    "allowbreak",
    "nobreak",
    "relax",
    "centering",
    "bf",
    "it",
    "cal",
    "sf",
    "tt",
    "rm",
    "normalsize",
    "small",
    "footnotesize",
    "scriptsize",
    "tiny",
    "large",
    "Large",
    "enspace",
    "thinspace",
    "medspace",
    "thickspace",
    "negthinspace",
    "cr",
    "triangleright",
    "Box",
    "square",
    "blacksquare",
    "qed",
]);

/** Commands whose arguments are dropped entirely. */
const DROPPED_WITH_ARG = new Set([
    "label",
    "tag",
    "hspace",
    "vspace",
    "phantom",
    "hphantom",
    "vphantom",
    "color",
    "kern",
    "mspace",
]);

/** Spacing commands followed by a bare dimension ("\\mkern-1.5mu"), dropped with it. */
const DIMENSIONED = new Set(["mkern", "hskip", "kern", "mskip", "vskip", "hspace"]);

const MATRIX_ENVS = new Set([
    "matrix",
    "pmatrix",
    "bmatrix",
    "Bmatrix",
    "vmatrix",
    "Vmatrix",
    "smallmatrix",
    "array",
    "tabular",
]);

const CASES_ENVS = new Set(["cases", "dcases", "rcases"]);

const CHAR_OPS: Record<string, Base> = {
    "+": { k: "op", v: "plus" },
    "-": { k: "op", v: "minus" },
    "−": { k: "op", v: "minus" },
    "×": { k: "op", v: "times" },
    "·": { k: "op", v: "times" },
    "⋅": { k: "op", v: "times" },
    "∘": { k: "op", v: "composed with" },
    "⊙": { k: "op", v: "element-wise times" },
    "⊗": { k: "op", v: "tensor" },
    "±": { k: "op", v: "plus or minus" },
    "=": { k: "rel", v: "equals" },
    "<": { k: "rel", v: "is less than" },
    ">": { k: "rel", v: "is greater than" },
    "≤": { k: "rel", v: "is less than or equal to" },
    "≥": { k: "rel", v: "is greater than or equal to" },
    "≠": { k: "rel", v: "is not equal to" },
    "≈": { k: "rel", v: "is approximately" },
    "∼": { k: "rel", v: "is distributed as" },
    "∈": { k: "rel", v: "in" },
    "→": { k: "rel", v: "to" },
    "←": { k: "rel", v: "gets" },
    "⇒": { k: "rel", v: "implies" },
    "∝": { k: "rel", v: "is proportional to" },
    "∞": { k: "symbol", v: "infinity" },
    "∂": { k: "symbol", v: "partial" },
    "∇": { k: "symbol", v: "nabla" },
    "…": { k: "symbol", v: DOTS },
    "⋯": { k: "symbol", v: DOTS },
    "∑": { k: "bigop", v: "the sum", integral: false, limit: false },
    "∏": { k: "bigop", v: "the product", integral: false, limit: false },
    "∫": { k: "bigop", v: "the integral", integral: true, limit: false },
    "/": { k: "slash" },
    ",": { k: "punct" },
    ";": { k: "punct" },
    ":": { k: "punct", colon: true },
    "!": { k: "factorial" },
    "|": { k: "bar", norm: false },
    "‖": { k: "bar", norm: true },
    "(": { k: "open", v: "(" },
    "[": { k: "open", v: "[" },
    ")": { k: "close", v: ")" },
    "]": { k: "close", v: "]" },
    "*": { k: "symbol", v: "star" },
};

const DELIMITER_COMMANDS: Record<string, Base> = {
    "{": { k: "open", v: "{" },
    "}": { k: "close", v: "}" },
    lbrace: { k: "open", v: "{" },
    rbrace: { k: "close", v: "}" },
    langle: { k: "open", v: "⟨" },
    rangle: { k: "close", v: "⟩" },
    lfloor: { k: "open", v: "⌊" },
    rfloor: { k: "close", v: "⌋" },
    lceil: { k: "open", v: "⌈" },
    rceil: { k: "close", v: "⌉" },
    lvert: { k: "bar", norm: false },
    rvert: { k: "bar", norm: false },
    "|": { k: "bar", norm: true },
    Vert: { k: "bar", norm: true },
    lVert: { k: "bar", norm: true },
    rVert: { k: "bar", norm: true },
};

const OPEN_PREFIX: Record<string, string> = {
    "{": "the set",
    "⟨": "the inner product of",
    "⌊": "the floor of",
    "⌈": "the ceiling of",
};

function tokenize(tex: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    const readGroupRaw = (): string | null => {
        while (tex[i] === " ") i += 1;
        if (tex[i] !== "{") return null;
        let depth = 0;
        const start = i + 1;
        for (; i < tex.length; i += 1) {
            if (tex[i] === "\\") {
                i += 1;
                continue;
            }
            if (tex[i] === "{") depth += 1;
            if (tex[i] === "}") {
                depth -= 1;
                if (depth === 0) {
                    i += 1;
                    return tex.slice(start, i - 1);
                }
            }
        }
        throw new Unreadable("unbalanced");
    };
    while (i < tex.length) {
        const ch = tex[i] ?? "";
        if (ch === "\\") {
            const rest = tex.slice(i + 1);
            const name = /^[a-zA-Z]+(?:@[a-zA-Z]+)*/.exec(rest)?.[0];
            if (name === undefined) {
                tokens.push({ t: "cmd", v: rest[0] ?? "" });
                i += 2;
                continue;
            }
            i += 1 + name.length;
            const star = tex[i] === "*";
            if (star) i += 1;
            if (TEXT_COMMANDS.has(name)) {
                const raw = readGroupRaw();
                if (raw !== null) {
                    const words = raw
                        .replace(/\\[,;:! _]/g, " ")
                        .replace(/\\([a-zA-Z]+)/g, " ")
                        .replace(/\\[^a-zA-Z\s]/g, "")
                        .replace(/[{}$]/g, "")
                        .replace(/\s+/g, " ")
                        .trim();
                    tokens.push({ t: "text", v: words, op: name === "operatorname" });
                    continue;
                }
            }
            if (DIMENSIONED.has(name)) {
                const dimension = /^\s*-?\d*\.?\d+\s*(?:pt|mu|em|ex|cm|mm|in|bp|sp|pc)/.exec(
                    tex.slice(i),
                )?.[0];
                if (dimension !== undefined) i += dimension.length;
                continue;
            }
            tokens.push({ t: "cmd", v: name });
            continue;
        }
        if (/\s/.test(ch) || ch === "~") {
            i += 1;
            continue;
        }
        const num = /^\d+(?:\.\d+)?/.exec(tex.slice(i))?.[0];
        if (num !== undefined) {
            tokens.push({ t: "num", v: num });
            i += num.length;
            continue;
        }
        if (ch === "{") tokens.push({ t: "open" });
        else if (ch === "}") tokens.push({ t: "close" });
        else if (ch === "^") tokens.push({ t: "sup" });
        else if (ch === "_") tokens.push({ t: "sub" });
        else if (ch === "&") tokens.push({ t: "amp" });
        else {
            const cp = tex.codePointAt(i) ?? 0;
            const char = String.fromCodePoint(cp);
            tokens.push({ t: "char", v: plainLetter(char) });
            i += char.length;
            continue;
        }
        i += 1;
    }
    return tokens;
}

/** Mathematical alphanumerics (𝑨, 𝐱, 𝙱) as the plain letter or digit they style. */
function plainLetter(char: string): string {
    const cp = char.codePointAt(0) ?? 0;
    if (cp >= 0x1d400 && cp <= 0x1d6a3) {
        const offset = (cp - 0x1d400) % 52;
        return String.fromCharCode(offset < 26 ? 65 + offset : 97 + offset - 26);
    }
    if (cp >= 0x1d7ce && cp <= 0x1d7ff) return String((cp - 0x1d7ce) % 10);
    return char;
}

class Parser {
    private pos = 0;
    private readonly tokens: Token[];

    constructor(tokens: Token[]) {
        this.tokens = tokens;
    }

    parseAll(): Atom[] {
        const atoms = this.parseSeq(() => false);
        if (this.pos < this.tokens.length) throw new Unreadable("trailing");
        return atoms;
    }

    private peek(): Token | undefined {
        return this.tokens[this.pos];
    }

    private parseSeq(stop: (token: Token) => boolean): Atom[] {
        const atoms: Atom[] = [];
        for (;;) {
            const token = this.peek();
            if (token === undefined || stop(token)) break;
            if (token.t === "close") break;
            if (token.t === "sub" || token.t === "sup") {
                // A script with no base, like "{}^{2}": attach to an empty group.
                const empty: Atom = { k: "group", items: [] };
                this.scripts(empty);
                atoms.push(empty);
                continue;
            }
            if (token.t === "char" && (token.v === "'" || token.v === "′")) {
                this.pos += 1;
                const last = atoms[atoms.length - 1];
                const prime: Atom = { k: "symbol", v: "prime" };
                if (last === undefined) throw new Unreadable("prime");
                last.sup = [...(last.sup ?? []), prime];
                continue;
            }
            const atom = this.parseAtom();
            if (atom === null) continue;
            this.scripts(atom);
            atoms.push(atom);
        }
        const over = atoms.findIndex((a) => a.k === "over");
        if (over >= 0) {
            return [
                {
                    k: "frac",
                    num: mergeWords(atoms.slice(0, over)),
                    den: mergeWords(atoms.slice(over + 1)),
                },
            ];
        }
        return mergeWords(atoms);
    }

    private scripts(atom: Atom): void {
        for (;;) {
            const token = this.peek();
            if (token?.t === "sub") {
                this.pos += 1;
                atom.sub = this.argument();
            } else if (token?.t === "sup") {
                this.pos += 1;
                atom.sup = [...(atom.sup ?? []), ...this.argument()];
            } else if (token?.t === "char" && (token.v === "'" || token.v === "′")) {
                this.pos += 1;
                atom.sup = [...(atom.sup ?? []), { k: "symbol", v: "prime" }];
            } else {
                return;
            }
        }
    }

    /** One argument: a braced group or a single token. */
    private argument(): Atom[] {
        const token = this.peek();
        if (token === undefined) throw new Unreadable("missing argument");
        if (token.t === "open") {
            this.pos += 1;
            const items = this.parseSeq(() => false);
            if (this.peek()?.t !== "close") throw new Unreadable("unclosed");
            this.pos += 1;
            return items;
        }
        if (token.t === "num" && token.v.length > 1) {
            // "x^23" is x squared, then 3.
            this.tokens.splice(
                this.pos,
                1,
                { t: "num", v: token.v[0] ?? "" },
                {
                    t: "num",
                    v: token.v.slice(1),
                },
            );
        }
        const atom = this.parseAtom();
        return atom === null ? [] : [atom];
    }

    private optionalBracket(): Atom[] | null {
        const token = this.peek();
        if (token?.t !== "char" || token.v !== "[") return null;
        this.pos += 1;
        const items = this.parseSeq((t) => t.t === "char" && t.v === "]");
        this.pos += 1;
        return items;
    }

    private parseAtom(): Atom | null {
        const token = this.tokens[this.pos];
        if (token === undefined) return null;
        this.pos += 1;
        switch (token.t) {
            case "num":
                return { k: "num", v: token.v };
            case "amp":
                return null;
            case "open": {
                const items = this.parseSeq(() => false);
                if (this.peek()?.t !== "close") throw new Unreadable("unclosed");
                this.pos += 1;
                if (
                    items.length === 1 &&
                    items[0] !== undefined &&
                    !items[0].sub &&
                    !items[0].sup
                ) {
                    return items[0];
                }
                return { k: "group", items };
            }
            case "close":
            case "sub":
            case "sup":
                throw new Unreadable("misplaced");
            case "text":
                return textAtom(token.v, token.op);
            case "char":
                return charAtom(token.v);
            case "cmd":
                return this.command(token.v);
        }
    }

    private command(name: string): Atom | null {
        if (IGNORED.has(name)) {
            if (name === "left" || name === "right") {
                const next = this.peek();
                if (next?.t === "char" && next.v === ".") this.pos += 1;
            }
            return null;
        }
        if (name === "middle") {
            const next = this.peek();
            if (next !== undefined) this.pos += 1;
            return { k: "rel", v: "given" };
        }
        if (name === "\\") return { k: "punct" };
        if (name === "over") return { k: "over" };
        if (DROPPED_WITH_ARG.has(name)) {
            this.argument();
            return null;
        }
        if (name === "textcolor") {
            this.argument();
            return { k: "group", items: this.argument() };
        }
        const greek = GREEK[name];
        if (greek !== undefined) return { k: "letter", v: greek };
        // A letter, so "\ell(x)" is "l of x".
        if (name === "ell") return { k: "letter", v: "l" };
        const symbol = SYMBOLS[name];
        if (symbol !== undefined) return { k: "symbol", v: symbol };
        const op = OPS[name];
        if (op !== undefined) return { k: "op", v: op };
        const rel = RELS[name];
        if (rel !== undefined) return { k: "rel", v: rel };
        const delimiter = DELIMITER_COMMANDS[name];
        if (delimiter !== undefined) return { ...delimiter };
        const fn = FUNCTIONS[name];
        if (fn !== undefined) {
            if (name === "arg") {
                const next = this.peek();
                if (next?.t === "cmd" && (next.v === "min" || next.v === "max")) {
                    this.pos += 1;
                    return bigop(`the arg ${next.v}`);
                }
            }
            return { k: "word", v: fn, fn: true };
        }
        const big = BIG_OPS[name];
        if (big !== undefined) return bigop(big);
        const accent = ACCENTS[name];
        if (accent !== undefined) return { k: "accent", ...accent, body: this.argument() };
        if (
            name === "frac" ||
            name === "dfrac" ||
            name === "tfrac" ||
            name === "cfrac" ||
            name === "nicefrac"
        ) {
            return { k: "frac", num: this.argument(), den: this.argument() };
        }
        if (name === "binom" || name === "dbinom" || name === "tbinom" || name === "choose") {
            return { k: "binom", top: this.argument(), bottom: this.argument() };
        }
        if (name === "sqrt") {
            const index = this.optionalBracket();
            return { k: "sqrt", index, body: this.argument() };
        }
        if (name === "not") {
            const next = this.parseAtom();
            if (next?.k === "rel") {
                if (next.v === "equals") return { k: "rel", v: "is not equal to" };
                return { k: "rel", v: `not ${next.v}` };
            }
            throw new Unreadable("not");
        }
        if (name === "stackrel" || name === "overset") {
            this.argument();
            const body = this.argument();
            return body.length === 1 && body[0] !== undefined
                ? body[0]
                : { k: "group", items: body };
        }
        if (name === "underbrace" || name === "overbrace") {
            const body = this.argument();
            // The brace's label names the part, so it's read after it rather than as a script.
            const label: Atom = { k: "group", items: [] };
            this.scripts(label);
            const named = [...(label.sub ?? []), ...(label.sup ?? [])];
            if (named.length === 0) return { k: "group", items: body };
            const which: Atom = { k: "word", v: "which is", fn: false };
            return { k: "group", items: [...body, { k: "punct" }, which, ...named] };
        }
        if (name === "underset") {
            const under = this.argument();
            const body = this.argument();
            const only = body.length === 1 ? body[0] : undefined;
            if (only?.k === "bigop") return { ...only, sub: under };
            return { k: "group", items: body };
        }
        if (name === "mathbb" || name === "mathbbm" || name === "mathds") {
            const body = this.argument();
            const only = body.length === 1 ? body[0] : undefined;
            if (only?.k === "letter" && only.v === "E") return { k: "expect" };
            if (only?.k === "letter" || only?.k === "num")
                return { k: "letter", v: only.v, bb: true };
            return { k: "group", items: body };
        }
        if (name === "mathcal" || name === "mathscr" || name === "mathfrak") {
            return groupOrSingle(this.argument());
        }
        if (WORD_FONTS.has(name)) return asWord(this.argument(), 2);
        if (FONTS.has(name)) return asWord(this.argument(), 3);
        if (name === "begin") return this.environment();
        if (name === "end") throw new Unreadable("stray end");
        // An unknown macro with an argument could mean anything; an unknown symbol on its own
        // shouldn't cost the whole span its reading.
        if (this.peek()?.t === "open") throw new Unreadable(`unknown command ${name}`);
        return { k: "symbol", v: "a symbol" };
    }

    private environmentName(): string {
        const open = this.tokens[this.pos];
        if (open?.t !== "open") throw new Unreadable("environment");
        let name = "";
        this.pos += 1;
        for (;;) {
            const token = this.tokens[this.pos];
            this.pos += 1;
            if (token === undefined) throw new Unreadable("environment");
            if (token.t === "close") break;
            if (token.t === "char" || token.t === "num") name += token.v;
        }
        return name.replace(/\*$/, "");
    }

    /** The rows and cells of a cases or matrix environment, up to its end. */
    private rows(what: string): Atom[][][] {
        const isEnd = (token: Token): boolean => token.t === "cmd" && token.v === "end";
        const rows: Atom[][][] = [];
        let row: Atom[][] = [];
        let cell: Atom[] = [];
        for (;;) {
            const token = this.peek();
            if (token === undefined) throw new Unreadable(what);
            if (isEnd(token)) break;
            if (token.t === "amp") {
                this.pos += 1;
                row.push(cell);
                cell = [];
                continue;
            }
            if (token.t === "cmd" && token.v === "\\") {
                this.pos += 1;
                row.push(cell);
                rows.push(row);
                row = [];
                cell = [];
                continue;
            }
            const part = this.parseSeq(
                (t) => t.t === "amp" || (t.t === "cmd" && (t.v === "\\" || t.v === "end")),
            );
            cell.push(...part);
            if (part.length === 0 && this.peek()?.t === "close") throw new Unreadable(what);
        }
        row.push(cell);
        rows.push(row);
        return rows.filter((r) => r.some((c) => c.length > 0));
    }

    private environment(): Atom {
        const name = this.environmentName();
        if (MATRIX_ENVS.has(name)) {
            const start = this.pos;
            try {
                const read = matrixWords(this.rows("matrix"));
                this.pos += 1;
                this.environmentName();
                if (read !== null) return { k: "symbol", v: read };
            } catch (error) {
                if (!(error instanceof Unreadable)) throw error;
            }
            this.pos = start;
            let depth = 0;
            while (this.pos < this.tokens.length) {
                const token = this.tokens[this.pos];
                if (token?.t === "cmd" && token.v === "begin") depth += 1;
                if (token?.t === "cmd" && token.v === "end") {
                    if (depth === 0) break;
                    depth -= 1;
                }
                this.pos += 1;
            }
            this.pos += 1;
            this.environmentName();
            return { k: "symbol", v: "a matrix" };
        }
        if (CASES_ENVS.has(name)) {
            const rows = this.rows("cases");
            this.pos += 1;
            this.environmentName();
            return { k: "cases", rows };
        }
        // aligned, split, gathered, equation and friends: read straight through.
        const items = this.parseSeq((t) => t.t === "cmd" && t.v === "end");
        this.pos += 1;
        this.environmentName();
        return { k: "group", items };
    }
}

/** A small matrix read out ("the vector a, b"), or null when it's too big to follow by ear. */
function matrixWords(rows: Atom[][][]): string | null {
    const cells = rows.flat();
    if (cells.length === 0 || cells.length > 9 || cells.some((cell) => cell.length === 0)) {
        return null;
    }
    if (rows.length === 1 || rows.every((row) => row.length === 1)) {
        return `the vector ${cells.map((cell) => speak(cell)).join(", ")}`;
    }
    return `the matrix with rows ${rows
        .map((row) => row.map((cell) => speak(cell)).join(", "))
        .join("; ")}`;
}

function bigop(v: string): Atom {
    return { k: "bigop", v, integral: v.includes("integral"), limit: v.startsWith("the limit") };
}

function groupOrSingle(items: Atom[]): Atom {
    if (items.length === 1 && items[0] !== undefined) return items[0];
    return { k: "group", items };
}

/** Letters inside a word font: two or more make a word ("softmax", "KL"). */
function asWord(items: Atom[], minLetters: number): Atom {
    const letters = items.every(
        (a, i) =>
            a.k === "letter" &&
            /^[A-Za-z]$/.test(a.v) &&
            (i === items.length - 1 || (!a.sub && !a.sup)),
    );
    if (letters && items.length >= minLetters) {
        const word = textAtom(items.map((a) => (a.k === "letter" ? a.v : "")).join(""), true);
        const last = items[items.length - 1];
        if (last?.sub) word.sub = last.sub;
        if (last?.sup) word.sup = last.sup;
        return word;
    }
    return groupOrSingle(items);
}

function textAtom(text: string, op: boolean): Atom {
    const compact = text.replace(/\s+/g, "");
    if (op) {
        const big = BIG_OPS[compact];
        if (big !== undefined) return bigop(big);
        const fn = FUNCTIONS[compact];
        if (fn !== undefined) return { k: "word", v: fn, fn: true };
    }
    if (/^[A-Za-z]$/.test(text)) return { k: "letter", v: text };
    if (/^\d+(?:\.\d+)?$/.test(text)) return { k: "num", v: text };
    return { k: "word", v: splitCamel(text), fn: true };
}

function splitCamel(text: string): string {
    return text.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");
}

function charAtom(ch: string): Atom | null {
    if (/^[A-Za-z]$/.test(ch)) return { k: "letter", v: ch };
    const greek = UNICODE_GREEK[ch];
    if (greek !== undefined) return { k: "letter", v: greek };
    const known = CHAR_OPS[ch];
    if (known !== undefined) return { ...known };
    if (ch === "." || ch === "?" || ch === "⁡" || ch === "⁢" || ch === "​") {
        return null;
    }
    throw new Unreadable(`unknown character ${ch}`);
}

/** Runs of plain letters that spell a known name ("softmax") become one word. */
function mergeWords(atoms: Atom[]): Atom[] {
    const out: Atom[] = [];
    let i = 0;
    while (i < atoms.length) {
        let merged = false;
        const first = atoms[i];
        if (first?.k === "letter" && /^[A-Za-z]$/.test(first.v) && !first.sub && !first.sup) {
            let end = i;
            let text = "";
            while (end < atoms.length) {
                const a = atoms[end];
                if (a?.k !== "letter" || !/^[A-Za-z]$/.test(a.v)) break;
                text += a.v;
                end += 1;
                if (a.sub || a.sup) break;
            }
            for (let len = end - i; len >= 2; len -= 1) {
                const word = text.slice(0, len);
                if (!KNOWN_WORDS.has(word)) continue;
                const last = atoms[i + len - 1];
                const atom = textAtom(word, true);
                if (last?.sub) atom.sub = last.sub;
                if (last?.sup) atom.sup = last.sup;
                out.push(atom);
                i += len;
                merged = true;
                break;
            }
        }
        if (!merged && first !== undefined) {
            out.push(first);
            i += 1;
        }
    }
    return out;
}

function hasOperator(atoms: Atom[]): boolean {
    return atoms.some(
        (a) =>
            a.k === "op" ||
            a.k === "rel" ||
            a.k === "slash" ||
            a.k === "punct" ||
            a.k === "bigop" ||
            (a.k === "group" && hasOperator(a.items)),
    );
}

function isTermStart(atom: Atom | undefined): boolean {
    if (atom === undefined) return false;
    return [
        "letter",
        "num",
        "word",
        "symbol",
        "group",
        "frac",
        "binom",
        "sqrt",
        "accent",
        "open",
        "bigop",
        "expect",
    ].includes(atom.k);
}

function matching(atoms: Atom[], from: number): number {
    let depth = 0;
    for (let i = from; i < atoms.length; i += 1) {
        const a = atoms[i];
        if (a?.k === "open") depth += 1;
        if (a?.k === "close") {
            depth -= 1;
            if (depth === 0) return i;
        }
    }
    throw new Unreadable("unmatched bracket");
}

function matchingBar(atoms: Atom[], from: number, norm: boolean): number {
    for (let i = from + 1; i < atoms.length; i += 1) {
        const a = atoms[i];
        if (a?.k === "bar" && a.norm === norm) return i;
    }
    return -1;
}

const NUMBER_WORDS: Record<string, string> = { "2": "squared", "3": "cubed" };

function supWords(sup: Atom[], more: boolean): string[] {
    const only = sup.length === 1 ? sup[0] : undefined;
    if (only !== undefined && !only.sub && !only.sup) {
        if (only.k === "num" && NUMBER_WORDS[only.v] !== undefined)
            return [NUMBER_WORDS[only.v] ?? ""];
        if (only.k === "symbol" && only.v === "transpose") return ["transpose"];
        if (only.k === "letter" && only.v === "T") return ["transpose"];
        if (only.k === "symbol" && only.v === "prime") return ["prime"];
        if (only.k === "symbol" && only.v === "star") return ["star"];
        if (only.k === "symbol" && only.v === "dagger") return ["dagger"];
        if (only.k === "symbol" && only.v === "composed with") return ["degrees"];
        if (only.k === "op" && only.v === "plus") return ["plus"];
        if (only.k === "op" && only.v === "minus") return ["minus"];
        if (only.k === "letter" && /^[A-Z]$/.test(only.v)) return ["super", only.v];
        if (only.k === "word") return ["super", only.v];
    }
    if (sup.every((a) => a.k === "symbol" && a.v === "prime")) {
        return [sup.length === 2 ? "double prime" : sup.length === 3 ? "triple prime" : "prime"];
    }
    if (sup.length === 2 && sup[0]?.k === "op" && sup[0].v === "minus" && sup[1]?.k === "num") {
        if (sup[1].v === "1") return ["inverse"];
    }
    const first = sup[0];
    const last = sup[sup.length - 1];
    if (
        first?.k === "open" &&
        first.v === "(" &&
        last?.k === "close" &&
        matching(sup, 0) === sup.length - 1
    ) {
        return ["super", speak(sup.slice(1, -1))];
    }
    const words = ["to the", speak(sup)];
    if (more && hasOperator(sup)) words.push(",");
    return words;
}

function scriptWords(atom: Atom, more: boolean): string[] {
    const words: string[] = [];
    if (atom.sub !== undefined && atom.sub.length > 0) {
        const sub = atom.sub.map((a, i, all): Atom =>
            a.k === "punct" && a.colon ? slice(all, i) : a,
        );
        words.push("sub", speak(sub));
        if ((more || atom.sup !== undefined) && hasOperator(atom.sub)) words.push(",");
    }
    if (atom.sup !== undefined && atom.sup.length > 0) words.push(...supWords(atom.sup, more));
    return words;
}

/**
 * "D_{KL}(q \| p)" read as "the KL divergence between q and p", rather than with "parallel to".
 * `open` is the bracket after the name. Null when it isn't a divergence.
 */
function divergence(
    name: Atom,
    atoms: Atom[],
    open: number,
): { words: string; end: number } | null {
    const sub = name.sub === undefined ? "" : speak(name.sub);
    const kl =
        (name.k === "letter" && name.v === "D" && sub === "KL") ||
        (name.k === "word" && (name.v === "KL" || name.v === "the KL divergence"));
    if (!kl || name.sup !== undefined) return null;
    const close = matching(atoms, open);
    const inner = atoms.slice(open + 1, close);
    const bar = inner.findIndex((a) => a.k === "bar" && a.norm);
    if (close < 0 || bar < 0 || inner.slice(bar + 1).some((a) => a.k === "bar" && a.norm)) {
        return null;
    }
    const left = speak(inner.slice(0, bar));
    const right = speak(inner.slice(bar + 1));
    return { words: `the KL divergence between ${left} and ${right}`, end: close + 1 };
}

/** A colon in a subscript: a range ("1 to T"), or a slice ("S sub all, up to j"). */
function slice(sub: Atom[], index: number): Atom {
    const open = (a: Atom | undefined) => a === undefined || (a.k === "punct" && !a.colon);
    const before = open(sub[index - 1]);
    const after = open(sub[index + 1]);
    if (before && after) return { k: "word", v: "all", fn: false };
    if (before) return { k: "word", v: "up to", fn: false };
    if (after) return { k: "word", v: "onward", fn: false };
    return { k: "rel", v: "to" };
}

function baseWords(atom: Atom): string {
    switch (atom.k) {
        case "letter":
        case "num":
        case "word":
        case "symbol":
            return atom.v;
        case "group":
            return hasOperator(atom.items) && (atom.sup || atom.sub)
                ? `the quantity ${speak(atom.items)},`
                : speak(atom.items);
        case "frac": {
            if (!hasOperator(atom.num) && !hasOperator(atom.den)) {
                return `${speak(atom.num)} over ${speak(atom.den)}`;
            }
            return `the fraction ${speak(atom.num)}, over ${speak(atom.den)}`;
        }
        case "binom":
            return `${speak(atom.top)} choose ${speak(atom.bottom)}`;
        case "sqrt": {
            const index = atom.index === null ? "" : speak(atom.index);
            const root =
                index === "" || index === "2"
                    ? "the square root of"
                    : index === "3"
                      ? "the cube root of"
                      : `the ${index}-th root of`;
            return `${root} ${speak(atom.body)}`;
        }
        case "accent":
            return atom.prefix ? `${atom.v} ${speak(atom.body)}` : `${speak(atom.body)} ${atom.v}`;
        case "cases":
            return `the cases ${atom.rows
                .map((row) => {
                    const [value, ...conditions] = row.map((cell) => speak(cell));
                    const condition = conditions.join(" ").trim();
                    if (condition === "") return value ?? "";
                    const joiner = /^(if|otherwise|for|when|else|where)\b/.test(condition)
                        ? ""
                        : "when ";
                    return `${value ?? ""}, ${joiner}${condition}`;
                })
                .join("; ")};`;
        default:
            throw new Unreadable(`no base for ${atom.k}`);
    }
}

function limitWords(atom: Atom): string[] {
    const words = [atom.k === "bigop" ? atom.v : ""];
    const { sub, sup } = atom;
    if (atom.k === "bigop" && atom.limit && sub) {
        words.push("as", speak(sub).replace(/\bto\b/, "goes to"));
        return words;
    }
    if (sub && sup) words.push("from", speak(sub), "to", speak(sup));
    else if (sub && sub.some((a) => a.k === "rel" && a.v === "equals"))
        words.push("from", speak(sub));
    else if (sub) words.push("over", speak(sub));
    else if (sup) words.push("to", speak(sup));
    return words;
}

function isDifferential(atoms: Atom[], at: number): boolean {
    const d = atoms[at];
    const v = atoms[at + 1];
    return (
        d?.k === "letter" &&
        d.v === "d" &&
        !d.sub &&
        !d.sup &&
        v?.k === "letter" &&
        at + 2 === atoms.length
    );
}

function speak(atoms: Atom[]): string {
    const out: string[] = [];
    let i = 0;
    while (i < atoms.length) {
        const a = atoms[i];
        if (a === undefined) break;
        const next = atoms[i + 1];
        const more = i + 1 < atoms.length;
        if (a.k === "symbol" && a.v === DOTS) {
            // "x sub 1, ..., x sub n" is a range; "a, b, ..." runs on; elsewhere they're dots.
            let after = i + 1;
            while (atoms[after]?.k === "punct") after += 1;
            const listed = out[out.length - 1] === "," && (after > i + 1 || after >= atoms.length);
            if (listed) {
                out.pop();
                out.push(after >= atoms.length ? ", and so on" : "through");
                i = after;
                continue;
            }
            out.push("dot dot dot");
            i += 1;
            continue;
        }
        const ordinal = ordinalOf(a.sup);
        if (ordinal !== null && (a.k === "letter" || a.k === "num" || a.k === "word")) {
            const word = a.k === "num" ? `${a.v}${ordinal}` : `${a.v}-${ordinal}`;
            out.push(
                word,
                ...scriptWords(
                    a.sub === undefined ? { k: "num", v: "" } : { k: "num", v: "", sub: a.sub },
                    more,
                ),
            );
            i += 1;
            continue;
        }
        switch (a.k) {
            case "bigop": {
                if (!a.sub && !a.sup && next?.k === "open") {
                    const close = matching(atoms, i + 1);
                    out.push(a.v, "of", speak(atoms.slice(i + 2, close)));
                    i = close + 1;
                    if (isTermStart(atoms[i])) out.push(",", "times");
                    else if (i < atoms.length) out.push(",");
                    continue;
                }
                let end = i + 1;
                let depth = 0;
                while (end < atoms.length) {
                    const b = atoms[end];
                    if (b?.k === "open") depth += 1;
                    if (b?.k === "close") {
                        if (depth === 0) break;
                        depth -= 1;
                    }
                    if (depth === 0 && (b?.k === "rel" || b?.k === "punct")) break;
                    end += 1;
                }
                let body = atoms.slice(i + 1, end);
                const lone = body.length === 1 ? body[0] : undefined;
                if (lone?.k === "group" && !lone.sub && !lone.sup) body = lone.items;
                let differential: string | null = null;
                if (a.integral && body.length >= 2 && isDifferential(body, body.length - 2)) {
                    differential = `d ${speak(body.slice(-1))}`;
                    body = body.slice(0, -2);
                }
                out.push(...limitWords(a));
                if (body.length > 0) out.push("of", speak(body));
                if (differential !== null) out.push(",", differential);
                if (end < atoms.length && body.length > 1) out.push(",");
                i = end;
                continue;
            }
            case "expect": {
                out.push("the expectation");
                if (a.sub) out.push("over", speak(a.sub));
                if (next?.k === "open") {
                    const close = matching(atoms, i + 1);
                    out.push("of", speak(atoms.slice(i + 2, close)));
                    i = close + 1;
                    if (i < atoms.length && hasOperator(atoms.slice(i - 1, i))) out.push(",");
                    continue;
                }
                i += 1;
                continue;
            }
            case "open": {
                const close = matching(atoms, i);
                const inner = atoms.slice(i + 1, close);
                const closing = atoms[close];
                const prefix = OPEN_PREFIX[a.v];
                const previous = atoms[i - 1];
                if (
                    prefix === undefined &&
                    previous !== undefined &&
                    isProductEnd(previous) &&
                    out[out.length - 1] !== "times"
                ) {
                    out.push("times");
                }
                const after = close + 1 < atoms.length;
                if (closing?.sup && hasOperator(inner)) {
                    out.push("the quantity", speak(inner), ",");
                } else {
                    if (prefix !== undefined) out.push(prefix);
                    out.push(speak(inner));
                }
                if (closing !== undefined) out.push(...scriptWords(closing, after));
                i = close + 1;
                if (after && hasOperator(inner) && !isTermStart(atoms[i])) out.push(",");
                if (isTermStart(atoms[i])) out.push(",", "times");
                continue;
            }
            case "close":
                i += 1;
                continue;
            case "bar": {
                const close = matchingBar(atoms, i, a.norm);
                if (close < 0) {
                    out.push(a.norm ? "parallel to" : "given");
                    i += 1;
                    continue;
                }
                const inner = speak(atoms.slice(i + 1, close));
                const closing = atoms[close];
                if (a.norm) {
                    const sub = closing?.sub ? `${speak(closing.sub)} ` : "";
                    out.push(`the ${sub}norm of`, inner);
                    if (closing?.sup) out.push(",", ...supWords(closing.sup, true));
                } else {
                    out.push("the absolute value of", inner);
                    if (closing?.sup) out.push(",", ...supWords(closing.sup, true));
                }
                i = close + 1;
                if (i < atoms.length) out.push(",");
                if (isTermStart(atoms[i])) out.push("times");
                continue;
            }
            case "slash":
                out.push(",", "over");
                i += 1;
                continue;
            case "punct":
                out.push(",");
                i += 1;
                continue;
            case "factorial":
                out.push("factorial");
                i += 1;
                continue;
            case "op":
            case "rel": {
                // "<<" and ">>" typed as two characters.
                const twice =
                    a.k === "rel" &&
                    next?.k === "rel" &&
                    next.v === a.v &&
                    (a.v === "is less than" || a.v === "is greater than");
                if (twice) {
                    out.push(a.v === "is less than" ? "is much less than" : "is much greater than");
                    i += 2;
                    continue;
                }
                const close = a.v === "is less than" ? angleClose(atoms, i) : -1;
                if (close > 0) {
                    // "<a, b>" is an inner product, not two comparisons.
                    out.push("the inner product of", speak(atoms.slice(i + 1, close)));
                    i = close + 1;
                    if (i < atoms.length) out.push(",");
                    continue;
                }
                out.push(a.v);
                i += 1;
                continue;
            }
            case "letter":
            case "word": {
                if (a.k === "letter" && a.bb && a.sup) {
                    out.push(a.v, speak(a.sup).replace(/\btimes\b/g, "by"));
                    i += 1;
                    continue;
                }
                const applies = (a.k === "letter" || a.fn) && next?.k === "open" && next.v === "(";
                const between = applies ? divergence(a, atoms, i + 1) : null;
                if (between !== null) {
                    out.push(between.words);
                    i = between.end;
                    if (i < atoms.length) out.push(",");
                    continue;
                }
                if (applies) {
                    out.push(a.v, ...scriptWords(a, true), "of");
                    i += 1;
                    const close = matching(atoms, i);
                    const inner = atoms.slice(i + 1, close);
                    // "p(\cdot)": the dot is a placeholder for the argument.
                    const placeholder =
                        inner.length === 1 && inner[0]?.k === "op" && inner[0].v === "times";
                    out.push(placeholder ? "dot" : speak(inner));
                    const closing = atoms[close];
                    i = close + 1;
                    if (closing?.sup) out.push(",", ...supWords(closing.sup, i < atoms.length));
                    if (isTermStart(atoms[i])) out.push(",", "times");
                    else if (i < atoms.length && hasOperator(inner)) out.push(",");
                    continue;
                }
                out.push(a.v, ...scriptWords(a, more));
                if (a.k === "word" && a.fn && FUNCTION_VALUES.has(a.v) && isTermStart(next)) {
                    out.push("of");
                }
                i += 1;
                continue;
            }
            default:
                out.push(baseWords(a), ...scriptWords(a, more));
                if (a.k === "frac" && more && (hasOperator(a.den) || hasOperator(a.num))) {
                    out.push(",");
                }
                if (a.k === "frac" && isTermStart(next)) out.push("times");
                i += 1;
        }
    }
    return out.join(" ");
}

/** The ">" closing "<a, b>": a comma between, and no other relation. */
function angleClose(atoms: Atom[], open: number): number {
    let comma = false;
    for (let i = open + 1; i < atoms.length; i += 1) {
        const a = atoms[i];
        if (a?.k === "punct") comma = true;
        if (a?.k === "rel") return a.v === "is greater than" && comma ? i : -1;
    }
    return -1;
}

const FUNCTION_VALUES = new Set(Object.values(FUNCTIONS));

function isProductEnd(atom: Atom): boolean {
    return atom.k === "num" || atom.k === "close" || atom.k === "frac" || atom.k === "sqrt";
}

function tidy(text: string): string {
    return text
        .replace(/\s+/g, " ")
        .replace(/\s+([,;])/g, "$1")
        .replace(/([,;])(?:\s*[,;])+/g, "$1")
        .replace(/^[\s,;]+|[\s,;]+$/g, "")
        .trim();
}

/** "an equation", or "equation 3" when it has a number like "(3)". */
export function unreadableEquation(number?: string | null): string {
    const label = number?.replace(/[()]/g, "").trim();
    return label ? `equation ${label}` : "an equation";
}

/**
 * TeX in English words a listener can follow: "softmax of Q K sub b transpose, over the square
 * root of d, times V sub b". Never throws.
 */
export function texToSpeech(tex: string, options: { number?: string | null } = {}): string {
    try {
        const atoms = new Parser(tokenize(tex.replace(/\.{3}/g, "\\ldots "))).parseAll();
        const text = tidy(speak(atoms));
        if (text === "" || /[\\{}^_]/.test(text)) return unreadableEquation(options.number);
        return text;
    } catch {
        return unreadableEquation(options.number);
    }
}
