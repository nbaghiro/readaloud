/**
 * The "Figures" background: small paper figures in the margins, such as a line plot, an attention
 * heatmap, a results table or a block diagram, each with its numbered caption. Drawn as inline SVG
 * at build time from a seeded generator, so every build draws the same figures.
 */

export type FigureKind =
    | "plot"
    | "heat"
    | "bars"
    | "flow"
    | "loss"
    | "table"
    | "confusion"
    | "scatter"
    | "speedup"
    | "hist"
    | "tree";

/** In page order: a page's first figure is a plot, its second a heatmap, and so on. */
const KINDS: FigureKind[] = [
    "plot",
    "heat",
    "bars",
    "flow",
    "loss",
    "table",
    "confusion",
    "scatter",
    "speedup",
    "hist",
    "tree",
];
const CAPTIONS: Record<FigureKind, string> = {
    plot: "Recall against k, two routers.",
    heat: "Attention weights of one head.",
    bars: "Tokens read per query.",
    flow: "The routing step.",
    loss: "Training loss, log scale.",
    table: "Recall of each router.",
    confusion: "Predicted against true section.",
    scatter: "Router score against relevance.",
    speedup: "Speedup at 64k tokens.",
    hist: "Block lengths in tokens.",
    tree: "Blocks merged into a summary tree.",
};

/** The width figures are drawn at; CSS scales the drawing to the margin. */
const W = 100;
const CAPTION_SIZE = 10.5;

const f = (n: number) => n.toFixed(1);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function seeded(seed: number): () => number {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const ink = (d: string, w = 1) => `<path d="${d}" class="s-ink" fill="none" stroke-width="${w}"/>`;
const acc = (d: string, w = 1.4, dash = "") =>
    `<path d="${d}" class="s-acc" fill="none" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
const rect = (x: number, y: number, w: number, h: number, cls: string, op: number) =>
    `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" class="${cls}" fill-opacity="${f(op)}"/>`;

type TextOptions = { anchor?: "start" | "middle" | "end"; italic?: boolean; bold?: boolean };
function text(x: number, y: number, s: string, size: number, o: TextOptions = {}) {
    const { anchor = "start", italic = true, bold = false } = o;
    return `<text x="${f(x)}" y="${f(y)}" font-size="${size}"${italic ? ' font-style="italic"' : ""}${bold ? ' font-weight="600"' : ""} text-anchor="${anchor}" class="f-ink">${esc(s)}</text>`;
}

/** Garamond runs at about 0.42 em a character; close enough to wrap a short caption. */
function wrap(s: string, size: number, width: number): string[] {
    const per = Math.floor(width / (size * 0.42));
    const lines: string[] = [];
    let cur = "";
    for (const word of s.split(" ")) {
        if (cur && cur.length + 1 + word.length > per) {
            lines.push(cur);
            cur = word;
        } else cur = cur ? `${cur} ${word}` : word;
    }
    if (cur) lines.push(cur);
    return lines;
}

/** An L-shaped pair of axes `h` tall, with four ticks on each. */
function axes(h: number): string {
    let g = ink(`M3 0V${f(h)}H${f(W)}`);
    for (let k = 1; k <= 4; k++) {
        g += ink(`M${f(3 + ((W - 3) * k) / 4)} ${f(h)}v3M3 ${f(h - (h * k) / 4.5)}h-3`, 0.8);
    }
    return g;
}

function line(points: [number, number][]): string {
    return points.map(([x, y], k) => `${k ? "L" : "M"}${f(x)} ${f(y)}`).join("");
}

function drawing(kind: FigureKind, r: () => number): { g: string; h: number } {
    if (kind === "plot") {
        const h = W * 0.72;
        const solid: [number, number][] = [];
        const dashed: [number, number][] = [];
        let dots = "";
        for (let k = 0; k <= 24; k++) {
            const t = k / 24;
            const x = 4 + t * (W - 6);
            const y1 = h - 3 - (h - 10) * (1 - Math.exp(-3.4 * t));
            solid.push([x, y1]);
            dashed.push([x, h - 3 - (h - 10) * 0.78 * Math.pow(t, 1.5)]);
            if (k % 6 === 3) dots += `<circle cx="${f(x)}" cy="${f(y1)}" r="1.8" class="f-ink"/>`;
        }
        const g =
            axes(h) +
            ink(line(solid), 1.2) +
            dots +
            acc(line(dashed), 1.4, "3 2.5") +
            text(W, h - 5, "k", 10, { anchor: "end" });
        return { g, h };
    }
    if (kind === "heat") {
        const n = 7;
        const c = W / n;
        let g = "";
        for (let i = 0; i < n; i++) {
            for (let j = 0; j <= i; j++) {
                const v = Math.min(
                    1,
                    Math.exp(-(i - j) * 0.9) * (0.45 + 0.5 * r()) + (j === 0 ? 0.3 : 0),
                );
                g += rect(j * c + 0.5, i * c + 0.5, c - 1, c - 1, "f-acc", 0.08 + v * 0.85);
            }
        }
        return { g: g + ink(`M0 0V${f(W)}H${f(W)}`, 0.8), h: W };
    }
    if (kind === "bars") {
        const h = W * 0.66;
        const n = 6;
        const bw = (W - 6) / n;
        const hi = Math.floor(r() * n);
        let g = "";
        for (let k = 0; k < n; k++) {
            const v = 0.25 + 0.7 * r();
            const blue = k === hi;
            g += rect(
                4 + k * bw + bw * 0.18,
                h - v * (h - 4),
                bw * 0.64,
                v * (h - 4),
                blue ? "f-acc" : "f-ink",
                blue ? 0.9 : 0.45,
            );
        }
        return { g: g + ink(`M0 ${f(h)}H${f(W)}`), h };
    }
    if (kind === "flow") {
        // Queries and keys meet in the router, which feeds attention.
        const bh = 18;
        const half = (W - 8) / 2;
        const box = (x: number, y: number, w: number, label: string, cls = "s-ink") =>
            `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${bh}" rx="2" class="${cls}" fill="none" stroke-width="1"/>` +
            text(x + w / 2, y + bh * 0.7, label, 11, { anchor: "middle" });
        const arrow = (x1: number, y1: number, x2: number, y2: number) =>
            ink(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`) +
            ink(`M${f(x2 - 3)} ${f(y2 - 4)}L${f(x2)} ${f(y2)}L${f(x2 + 3)} ${f(y2 - 4)}`);
        let g = box(0, 0, half, "Q") + box(W - half, 0, half, "K");
        g += arrow(half / 2, bh, W / 2 - 6, bh + 22) + arrow(W - half / 2, bh, W / 2 + 6, bh + 22);
        g += box(W * 0.15, bh + 22, W * 0.7, "router", "s-acc");
        g += arrow(W / 2, bh * 2 + 22, W / 2, bh * 2 + 44);
        g += box(W * 0.15, bh * 2 + 44, W * 0.7, "attend");
        return { g, h: bh * 3 + 44 };
    }
    if (kind === "loss") {
        // Training loss in ink, noisy; validation in blue, dashed. The y axis is in decades.
        const h = W * 0.72;
        let g = ink(`M14 0V${f(h)}H${f(W)}`);
        ["10⁰", "10⁻¹", "10⁻²"].forEach((label, k) => {
            const y = 4 + k * ((h - 8) / 2.2);
            g +=
                ink(`M14 ${f(y)}h-3`, 0.8) +
                text(10, y + 3, label, 7.5, { anchor: "end", italic: false });
        });
        const train: [number, number][] = [];
        const val: [number, number][] = [];
        for (let k = 0; k <= 40; k++) {
            const t = k / 40;
            const x = 15 + t * (W - 17);
            const base = 6 + (h - 18) * (1 - Math.exp(-4 * t)) * 0.8 + t * 6;
            train.push([x, base + (r() - 0.5) * 6 * (1 - t * 0.5)]);
            if (k % 4 === 0) val.push([x, base - 3 + t * 8]);
        }
        return { g: g + ink(line(train), 0.9) + acc(line(val), 1.3, "3 2.5"), h };
    }
    if (kind === "table") {
        // A booktabs table: a header and three rows, the best value in bold.
        const rows: [string, string, boolean][] = [
            ["fixed stride", "0.84", false],
            ["dense", "0.91", false],
            ["learned router", "0.93", true],
        ];
        const lh = 15;
        let g = ink(`M0 1H${W}`, 1.1);
        g += text(2, 12, "Method", 10, { italic: false, bold: true });
        g += text(W - 2, 12, "R@8", 10, { anchor: "end", italic: false, bold: true });
        g += ink(`M0 17H${W}`, 0.6);
        rows.forEach(([name, value, best], k) => {
            const y = 17 + lh * (k + 1) - 4;
            g += text(2, y, name, 10, { italic: false });
            g += text(W - 2, y, value, 10, { anchor: "end", italic: false, bold: best });
        });
        const h = 17 + lh * rows.length + 3;
        return { g: g + ink(`M0 ${h}H${W}`, 1.1), h };
    }
    if (kind === "confusion") {
        const n = 5;
        const c = W / n;
        let g = "";
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                const v =
                    i === j
                        ? 0.65 + 0.3 * r()
                        : Math.abs(i - j) === 1
                          ? 0.1 + 0.2 * r()
                          : 0.03 * r();
                g += rect(j * c + 0.5, i * c + 0.5, c - 1, c - 1, "f-acc", 0.06 + v * 0.85);
            }
        }
        return { g: g + ink(`M0 0V${f(W)}H${f(W)}`, 0.8), h: W };
    }
    if (kind === "scatter") {
        const h = W * 0.72;
        let g = axes(h);
        for (let k = 0; k < 26; k++) {
            const t = r();
            const x = 8 + t * (W - 14);
            const y = h - 6 - t * (h - 16) + (r() - 0.5) * 22;
            g += `<circle cx="${f(x)}" cy="${f(Math.min(h - 3, Math.max(3, y)))}" r="1.6" class="f-ink" fill-opacity=".7"/>`;
        }
        return { g: g + acc(`M6 ${f(h - 4)}L${f(W - 3)} ${f(10)}`, 1.3), h };
    }
    if (kind === "speedup") {
        // Two horizontal bars: dense attention and the routed version, with its speedup.
        const bh = 13;
        let g = text(0, 10, "dense", 10, { italic: false });
        g +=
            rect(0, 14, W * 0.26, bh, "f-ink", 0.45) +
            text(W * 0.26 + 4, 24, "1×", 9.5, { italic: false });
        g += text(0, 46, "routed", 10, { italic: false });
        g +=
            rect(0, 50, W * 0.82, bh, "f-acc", 0.85) +
            text(W * 0.82 + 4, 60, "3.2×", 9.5, { italic: false });
        return { g: g + ink(`M0 8V${f(50 + bh + 4)}`, 0.8), h: 50 + bh + 4 };
    }
    if (kind === "hist") {
        const h = W * 0.6;
        const n = 14;
        const bw = (W - 4) / n;
        let g = "";
        for (let k = 0; k < n; k++) {
            const t = (k + 0.5) / n;
            const v = Math.min(
                1,
                Math.exp(-Math.pow(Math.log(t * 3.2) / 0.6, 2) / 2) * (0.85 + 0.25 * r()),
            );
            g += rect(2 + k * bw, h - v * (h - 4), bw - 0.6, v * (h - 4), "f-ink", 0.4);
        }
        const mean = 2 + 0.36 * (W - 4);
        return { g: g + acc(`M${f(mean)} 0V${f(h)}`, 1.2, "2.5 2") + ink(`M0 ${f(h)}H${f(W)}`), h };
    }
    // A summary tree: four blocks merge in pairs into one summary, drawn in blue.
    const leaves = [12, 37, 63, 88];
    const y0 = 6;
    const y1 = 34;
    const y2 = 62;
    let g = "";
    g += ink(
        `M${leaves[0]} ${y2}L25 ${y1}L${leaves[1]} ${y2}M${leaves[2]} ${y2}L75 ${y1}L${leaves[3]} ${y2}`,
        0.9,
    );
    g += ink(`M25 ${y1}L50 ${y0}L75 ${y1}`, 0.9);
    leaves.forEach((x) => (g += rect(x - 6, y2 - 1, 12, 9, "f-ink", 0.45)));
    g += `<circle cx="25" cy="${y1}" r="4.5" class="s-ink f-bg" stroke-width="1"/><circle cx="75" cy="${y1}" r="4.5" class="s-ink f-bg" stroke-width="1"/>`;
    g += `<circle cx="50" cy="${y0}" r="5" class="f-acc" fill-opacity=".85"/>`;
    return { g, h: y2 + 9 };
}

/** One figure with its caption below, as an SVG string, and its height over its width. */
export function figure(kind: FigureKind, n: number, seed: number): { svg: string; ratio: number } {
    const { g, h } = drawing(kind, seeded(seed));
    const lines = wrap(`Fig. ${n}. ${CAPTIONS[kind]}`, CAPTION_SIZE, W);
    const lh = CAPTION_SIZE * 1.3;
    const caption = lines
        .map((ln, j) => text(0, h + 8 + CAPTION_SIZE + j * lh, ln, CAPTION_SIZE, { italic: false }))
        .join("");
    const total = h + 12 + lines.length * lh + 4;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -2 ${W + 8} ${f(total)}" focusable="false"><g opacity=".34">${g}</g><g opacity=".45">${caption}</g></svg>`;
    return { svg, ratio: total / (W + 8) };
}

export type Placed = {
    svg: string;
    /** Height over width, so CSS can keep the figure inside its band. */
    ratio: number;
    side: "left" | "right";
    /** Where the figure's centre sits, as a fraction of the band's height. */
    at: number;
    /** A second figure down the same margin, drawn only in tall bands. */
    tallOnly: boolean;
};

const kindAt = (n: number): FigureKind => KINDS[(n - 1) % KINDS.length] ?? "plot";

/** The figures for the band at `index` of the pure Figures background: one in each margin, two in tall bands. */
export function band(index: number): Placed[] {
    const r = seeded(1009 * (index + 1) + "figures".length * 97);
    const out: Placed[] = [];
    (["left", "right"] as const).forEach((side, s) => {
        for (let k = 0; k < 2; k++) {
            const n = index * 4 + s * 2 + k + 1;
            out.push({
                ...figure(kindAt(n), n, Math.floor(r() * 1e6) + 1),
                side,
                at: k === 0 ? 0.18 + r() * 0.12 : 0.62 + r() * 0.12,
                tallOnly: k === 1,
            });
        }
    });
    return out;
}

/** One figure of the mixed background, numbered `n` in page order. */
export function single(n: number, side: "left" | "right", at: number, tallOnly = false): Placed {
    return { ...figure(kindAt(n), n, 7919 * n), side, at, tallOnly };
}
