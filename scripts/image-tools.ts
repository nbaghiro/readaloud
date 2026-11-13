import { execFile, spawnSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

/** ImageMagick and Poppler, from Homebrew, for figures and covers. */

const run = promisify(execFile);

const TOOLS: [string, string][] = [
    ["magick", "brew install imagemagick"],
    ["pdftoppm", "brew install poppler"],
    ["pdfinfo", "brew install poppler"],
];

/** Fails with what to install when a tool is missing. */
export function checkTools(): void {
    const missing = TOOLS.filter(
        ([tool]) => spawnSync(tool, ["-v"], { stdio: "ignore" }).error !== undefined,
    );
    if (missing.length > 0) {
        const lines = missing.map(([tool, fix]) => `  ${tool}: ${fix}`).join("\n");
        throw new Error(`The demo build needs these tools:\n${lines}`);
    }
}

export async function imageSize(path: string): Promise<{ width: number; height: number }> {
    const { stdout } = await run("magick", ["identify", "-format", "%w %h\n", `${path}[0]`]);
    const [width, height] = (stdout.split("\n")[0] ?? "").split(" ").map(Number);
    return { width: width ?? 0, height: height ?? 0 };
}

function input(path: string): string[] {
    // Vector figures are drawn at a resolution that stays sharp at 1200 px.
    const density = /\.(svg|pdf|eps)$/i.test(path) ? ["-density", "200"] : [];
    return [...density, `${path}[0]`];
}

/**
 * One WebP for a figure, at most 1200 px wide, on white so it reads in both themes. Several
 * panels are set in rows of up to three at the same height.
 */
export async function figureWebp(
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
    await run("magick", args, { maxBuffer: 1 << 26 });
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
