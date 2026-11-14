/**
 * The "Margin notes" background: equation fragments and references written up the page edges in
 * italic Garamond, as a reader annotates a printed paper. Each section of a page is a band, and a
 * band's notes come from a seeded generator, so every build draws the same notes in the same
 * places. Positions are fractions of the band's height; `margin-notes.astro` turns them into CSS.
 */

const MATH = [
    "softmax(QKᵀ/√d) V",
    "Σᵢ αᵢ vᵢ",
    "O(n log n)",
    "p(x | θ)",
    "∇θ L(θ)",
    "‖x‖₂ ≤ 1",
    "argmaxₖ s(q, bₖ)",
    "k = 8 blocks",
    "d = 64",
    "E[x] = μ",
    "f(x) = Wx + b",
    "λ → 0",
];
const NOTES = [
    "cf. Eq. (1)",
    "see §2.1",
    "Fig. 2",
    "Lemma 1",
    "proof in App. A",
    "Table 1",
    "§3 Results",
    "Algorithm 1",
];

export type Note = {
    text: string;
    side: "left" | "right";
    /** Font size in pixels on wide screens. */
    size: number;
    /** Where the note's centre sits, as a fraction of the band's height. */
    at: number;
    /** A pencil bracket beside it: the band's first note is blue, the rest ink. */
    bracket: "accent" | "ink";
    /** Only the first note of a band is drawn on phones. */
    wideOnly: boolean;
};

export type Band = {
    notes: Note[];
    /** A large, very faint displayed equation half off one edge, on wide screens. */
    big: { text: string; side: "left" | "right"; at: number } | null;
};

function seeded(seed: number): () => number {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** The notes for the band at `index`, counting from the top of the page. */
export function band(index: number): Band {
    // The seed matches the design's generator, so the notes match the approved page.
    const r = seeded(1009 * (index + 1) + "margins".length * 97);
    const notes: Note[] = [];
    for (let k = 0; k < 2; k++) {
        const left = (index + k) % 2 === 0;
        const isMath = (index + k) % 3 !== 2;
        const text = isMath
            ? (MATH[(index * 2 + k) % MATH.length] ?? "")
            : (NOTES[(index + k) % NOTES.length] ?? "");
        const size = 24 + r() * 6;
        const at = 0.25 + 0.5 * r();
        notes.push({
            text,
            side: left ? "left" : "right",
            size,
            at,
            bracket: index === 0 && k === 0 ? "accent" : "ink",
            wideOnly: k > 0,
        });
    }
    const big =
        index % 2 === 1
            ? {
                  text: MATH[(index * 5) % MATH.length] ?? "",
                  side: index % 4 === 1 ? ("left" as const) : ("right" as const),
                  at: 0.72,
              }
            : null;
    return { notes, big };
}
