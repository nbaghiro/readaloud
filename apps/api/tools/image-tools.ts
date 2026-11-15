import { execFile, spawnSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

/** ImageMagick and Poppler, from Homebrew, for figures and covers. */

const execFileAsync = promisify(execFile);

/** Runs a tool, giving up after two minutes so one broken image can't stall the build. */
function run(tool: string, args: string[]): Promise<{ stdout: string }> {
    return execFileAsync(tool, args, { timeout: 120_000, maxBuffer: 1 << 26 });
}

const TOOLS: [string, string][] = [
    ["magick", "brew install imagemagick"],
    ["pdftoppm", "brew install poppler"],
    ["pdfinfo", "brew install poppler"],
    ["rsvg-convert", "brew install librsvg"],
];

/** Fails with what to install when a tool is missing. */
export function checkTools(): void {
    const missing = TOOLS.filter(
        ([tool]) => spawnSync(tool, ["-v"], { stdio: "ignore" }).error !== undefined,
    );
    if (missing.length > 0) {
        const lines = missing.map(([tool, fix]) => `  ${tool}: ${fix}`).join("\n");
        throw new Error(`The papers build needs these tools:\n${lines}`);
    }
}

export async function imageSize(path: string): Promise<{ width: number; height: number }> {
    const { stdout } = await run("magick", ["identify", "-format", "%w %h\n", `${path}[0]`]);
    const [width, height] = (stdout.split("\n")[0] ?? "").split(" ").map(Number);
    return { width: width ?? 0, height: height ?? 0 };
}

function input(path: string): string[] {
    // Vector figures are drawn at a resolution that stays sharp at 1200 px.
    const density = /\.(pdf|eps)$/i.test(path) ? ["-density", "200"] : [];
    return [...density, `${path}[0]`];
}

/** SVG drawn by librsvg, since ImageMagick's own renderer drops strokes from matplotlib plots. */
async function rasterSvg(path: string, dir: string, index: number): Promise<string> {
    if (!/\.svg$/i.test(path)) return path;
    const output = join(dir, `svg-${index}.png`);
    await run("rsvg-convert", [
        "--width",
        "2000",
        "--keep-aspect-ratio",
        "--background-color",
        "white",
        "--output",
        output,
        path,
    ]);
    return output;
}

/**
 * One WebP for a figure, at most 1200 px wide, on white so it reads in both themes. Several
 * panels are set in rows of up to three at the same height.
 */
export async function figureWebp(
    sources: string[],
    output: string,
): Promise<{ width: number; height: number }> {
    const dir = await mkdtemp(join(tmpdir(), "readaloud-figure-"));
    try {
        const paths = await Promise.all(sources.map((path, i) => rasterSvg(path, dir, i)));
        return await composeWebp(paths, output);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

async function composeWebp(
    paths: string[],
    output: string,
): Promise<{ width: number; height: number }> {
    const args: string[] = [];
    if (paths.length === 1 && paths[0] !== undefined) {
        args.push(...input(paths[0]), "-background", "white", "-flatten");
    } else {
        const perRow = paths.length === 4 ? 2 : 3;
        for (let i = 0; i < paths.length; i += perRow) {
            args.push("(");
            for (const path of paths.slice(i, i + perRow)) {
                args.push(
                    "(",
                    ...input(path),
                    "-background",
                    "white",
                    "-flatten",
                    "-resize",
                    "x500",
                    ")",
                );
            }
            args.push("-background", "white", "-gravity", "center", "+append", ")");
        }
        args.push("-background", "white", "-gravity", "center", "-append");
    }
    args.push("-resize", "1200x>", "-quality", "80", output);
    await run("magick", args);
    return imageSize(output);
}

/** Page 1 of the PDF as a 600 px wide WebP. */
export async function coverWebp(
    pdf: string,
    output: string,
): Promise<{ width: number; height: number }> {
    const dir = await mkdtemp(join(tmpdir(), "readaloud-cover-"));
    try {
        await run("pdftoppm", ["-f", "1", "-l", "1", "-r", "110", "-png", pdf, join(dir, "page")]);
        const page = (await readdir(dir)).find((name) => name.endsWith(".png"));
        if (page === undefined) throw new Error(`pdftoppm made no image from ${pdf}.`);
        await run("magick", [
            join(dir, page),
            "-background",
            "white",
            "-flatten",
            "-resize",
            "600x",
            "-quality",
            "80",
            output,
        ]);
        return imageSize(output);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

export async function pdfPageCount(pdf: string): Promise<number | null> {
    const { stdout } = await run("pdfinfo", [pdf]);
    const match = /^Pages:\s+(\d+)/m.exec(stdout);
    return match?.[1] === undefined ? null : Number(match[1]);
}
