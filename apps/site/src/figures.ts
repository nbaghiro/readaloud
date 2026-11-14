/**
 * The "Figures" background: small paper figures in the margins, a line plot, an attention
 * heatmap, a bar chart and a block diagram, each with its numbered caption. Drawn as inline SVG
 * at build time from a seeded generator, so every build draws the same figures.
 */

export type FigureKind = "plot" | "heat" | "bars" | "flow";

const KINDS: FigureKind[] = ["plot", "heat", "bars", "flow"];
const CAPTIONS: Record<FigureKind, string> = {
    plot: "Recall against k, two routers.",
    heat: "Attention weights of one head.",
    bars: "Tokens read per query.",
    flow: "The routing step.",
};

/** The width figures are drawn at; CSS scales the drawing to the margin. */
const W = 100;
const CAPTION_SIZE = 10;

const f = (n: number) => n.toFixed(1);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function seeded(seed: number): () => number {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const ink = (d: string, w = 1) => `<path d="${d}" class="s-ink" fill="none" stroke-width="${w}"/>`;

function text(x: number, y: number, s: string, size: number, anchor = "start", italic = true) {
    return `<text x="${f(x)}" y="${f(y)}" font-size="${size}"${italic ? ' font-style="italic"' : ""} text-anchor="${anchor}" class="f-ink">${esc(s)}</text>`;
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

function drawing(kind: FigureKind, r: () => number): { g: string; h: number } {
    let g = "";
    if (kind === "plot") {
        const h = W * 0.72;
        g += ink(`M3 0V${f(h)}H${f(W)}`);
        for (let k = 1; k <= 4; k++) {
            g += ink(`M${f(3 + ((W - 3) * k) / 4)} ${f(h)}v3M3 ${f(h - (h * k) / 4.5)}h-3`, 0.8);
        }
        let solid = "";
        let dashed = "";
        let dots = "";
        for (let k = 0; k <= 24; k++) {
            const t = k / 24;
            const x = 4 + t * (W - 6);
            const y1 = h - 3 - (h - 10) * (1 - Math.exp(-3.4 * t));
            const y2 = h - 3 - (h - 10) * 0.78 * Math.pow(t, 1.5);
            solid += `${k ? "L" : "M"}${f(x)} ${f(y1)}`;
            dashed += `${k ? "L" : "M"}${f(x)} ${f(y2)}`;
            if (k % 6 === 3) dots += `<circle cx="${f(x)}" cy="${f(y1)}" r="1.8" class="f-ink"/>`;
        }
        g += ink(solid, 1.2) + dots;
        g += `<path d="${dashed}" class="s-acc" fill="none" stroke-width="1.4" stroke-dasharray="3 2.5"/>`;
        g += text(W, h - 5, "k", 10, "end");
        return { g, h };
    }
    if (kind === "heat") {
        const n = 7;
        const c = W / n;
        for (let i = 0; i < n; i++) {
            for (let j = 0; j <= i; j++) {
                const v = Math.min(
                    1,
                    Math.exp(-(i - j) * 0.9) * (0.45 + 0.5 * r()) + (j === 0 ? 0.3 : 0),
                );
                g += `<rect x="${f(j * c + 0.5)}" y="${f(i * c + 0.5)}" width="${f(c - 1)}" height="${f(c - 1)}" class="f-acc" fill-opacity="${f(0.08 + v * 0.85)}"/>`;
            }
        }
        g += ink(`M0 0V${f(W)}H${f(W)}`, 0.8);
        return { g, h: W };
    }
    if (kind === "bars") {
        const h = W * 0.66;
        const n = 6;
        const bw = (W - 6) / n;
        const hi = Math.floor(r() * n);
        for (let k = 0; k < n; k++) {
            const v = 0.25 + 0.7 * r();
            const blue = k === hi;
            g += `<rect x="${f(4 + k * bw + bw * 0.18)}" y="${f(h - v * (h - 4))}" width="${f(bw * 0.64)}" height="${f(v * (h - 4))}" class="${blue ? "f-acc" : "f-ink"}" fill-opacity="${blue ? 0.9 : 0.45}"/>`;
        }
        g += ink(`M0 ${f(h)}H${f(W)}`);
        return { g, h };
    }
    // A block diagram: queries and keys meet in the router, which feeds attention.
    const bh = 18;
    const half = (W - 8) / 2;
    const box = (x: number, y: number, w: number, label: string, cls = "s-ink") =>
        `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${bh}" rx="2" class="${cls}" fill="none" stroke-width="1"/>` +
        text(x + w / 2, y + bh * 0.7, label, 11, "middle");
    const arrow = (x1: number, y1: number, x2: number, y2: number) =>
        ink(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`) +
        ink(`M${f(x2 - 3)} ${f(y2 - 4)}L${f(x2)} ${f(y2)}L${f(x2 + 3)} ${f(y2 - 4)}`);
    g += box(0, 0, half, "Q") + box(W - half, 0, half, "K");
    g += arrow(half / 2, bh, W / 2 - 6, bh + 22) + arrow(W - half / 2, bh, W / 2 + 6, bh + 22);
    g += box(W * 0.15, bh + 22, W * 0.7, "router", "s-acc");
    g +=
        arrow(W / 2, bh * 2 + 22, W / 2, bh * 2 + 44) +
        box(W * 0.15, bh * 2 + 44, W * 0.7, "attend");
    return { g, h: bh * 3 + 44 };
}

/** One figure with its caption below, as an SVG string `W` wide. */
export function figure(kind: FigureKind, n: number, seed: number): string {
    const { g, h } = drawing(kind, seeded(seed));
    const lines = wrap(`Fig. ${n}. ${CAPTIONS[kind]}`, CAPTION_SIZE, W);
    const lh = CAPTION_SIZE * 1.3;
    const caption = lines
        .map((ln, j) => text(0, h + 8 + CAPTION_SIZE + j * lh, ln, CAPTION_SIZE, "start", false))
        .join("");
    const total = h + 12 + lines.length * lh;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -2 ${W + 8} ${f(total + 4)}" focusable="false"><g opacity=".34">${g}</g><g opacity=".45">${caption}</g></svg>`;
}

export type Placed = {
    svg: string;
    side: "left" | "right";
    /** Where the figure's centre sits, as a fraction of the band's height. */
    at: number;
    /** A second figure down the same margin, drawn only in tall bands. */
    tallOnly: boolean;
};

/** The figures for the band at `index` of the pure Figures background: one in each margin, two in tall bands. */
export function band(index: number): Placed[] {
    const r = seeded(1009 * (index + 1) + "figures".length * 97);
    const out: Placed[] = [];
    (["left", "right"] as const).forEach((side, s) => {
        for (let k = 0; k < 2; k++) {
            const kind = KINDS[(index * 2 + s + 2 * k) % 4] ?? "plot";
            out.push({
                svg: figure(kind, index * 3 + s * 2 + k + 1, Math.floor(r() * 1e6) + 1),
                side,
                at: k === 0 ? 0.18 + r() * 0.12 : 0.62 + r() * 0.12,
                tallOnly: k === 1,
            });
        }
    });
    return out;
}

/** The single figure a band of the mixed background draws in place of one note. */
export function single(index: number, n: number, side: "left" | "right", at: number): Placed {
    const kind = KINDS[(n - 1) % 4] ?? "plot";
    return { svg: figure(kind, n, 7919 * (index + 1)), side, at, tallOnly: false };
}
