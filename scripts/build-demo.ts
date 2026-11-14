import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { fetchPaper } from "@readaloud/arxiv/fetch-paper";
import type { Document } from "@readaloud/core/document";
import { DEMO_ACCOUNTS } from "./demo-manifest.ts";
import { DownloadCache, USER_AGENT } from "./download-cache.ts";
import { checkTools, coverWebp, figureWebp, pdfPageCount } from "./image-tools.ts";
import { checkManifest } from "./manifest-check.ts";
import { spokenWords } from "./spoken-words.ts";
import { standaloneSvg } from "./svg-drawing.ts";

/**
 * The demo data build: `pnpm demo:build [--refresh] [--only <arxivId>]`. Fetches each paper in
 * `demo-manifest.ts` from arXiv, parses it with `packages/arxiv` exactly as the phone does, and
 * writes `apps/app/fixtures/demo/`. The contract is in `.docs/plan-v1.md` under "Demo fixtures".
 */

const here = dirname(fileURLToPath(import.meta.url));
const CACHE = join(here, ".cache");
const OUT = join(here, "..", "apps", "app", "fixtures", "demo");

export type FixturePaper = {
    arxivId: string;
    version: string | null;
    /** Folder under `papers/`: the id with "/" as "_". */
    dir: string;
    title: string;
    byline: string;
    license: string;
    htmlUrl: string;
    pageCount: number | null;
    spokenWords: number;
    categories: string[];
    files: string[];
};

type Manifest = {
    builtAt: string;
    accounts: typeof DEMO_ACCOUNTS;
    papers: FixturePaper[];
};

function dirFor(arxivId: string): string {
    return arxivId.replace("/", "_");
}

function imageName(url: string): string {
    const base = (
        url
            .replace(/[?#].*$/, "")
            .split("/")
            .pop() ?? "image"
    ).replace(/[^a-zA-Z0-9._-]/g, "_");
    const named = extname(base) === "" ? `${base}.png` : base;
    const hash = createHash("sha1").update(url).digest("hex").slice(0, 8);
    return `img-${hash}-${named.slice(-60)}`;
}

async function buildPaper(
    cache: DownloadCache,
    arxivId: string,
    version: string | null,
): Promise<FixturePaper> {
    const dir = dirFor(arxivId);
    const out = join(OUT, "papers", dir);
    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });

    const fetched = await fetchPaper(
        { id: arxivId, version },
        { id: "fixture", fetch: cache.fetcher(dir), userAgent: USER_AGENT },
    );
    const document: Document = fetched.document;
    const files: string[] = ["document.json"];
    const figures = new Map(fetched.figureImages.map((entry) => [entry.blockId, entry.images]));

    let n = 0;
    for (const section of document.sections) {
        for (const block of section.blocks) {
            if (block.type !== "figure") continue;
            const images = figures.get(block.id);
            if (images === undefined || images.length === 0) continue;
            n += 1;
            const name = `fig-${n}.webp`;
            try {
                const paths: string[] = [];
                for (const [index, image] of images.entries()) {
                    if (image.svg !== undefined) {
                        // A drawing inline in the page: saved as an SVG file and drawn like the rest.
                        const path = join(CACHE, dir, `drawing-${n}-${index}.svg`);
                        await writeFile(path, standaloneSvg(image.svg));
                        paths.push(path);
                    } else {
                        paths.push(await cache.file(image.url, dir, imageName(image.url)));
                    }
                }
                const size = await figureWebp(paths, join(out, name));
                block.image = { uri: `fixture:${dir}/${name}`, ...size };
                files.push(name);
            } catch (error) {
                const reason = error instanceof Error ? error.message : String(error);
                console.warn(`  ${block.label || block.id}: kept the remote image (${reason})`);
            }
        }
    }

    const pdf = await cache.file(
        `https://arxiv.org/pdf/${arxivId}${version ?? ""}`,
        dir,
        "paper.pdf",
    );
    const cover = await coverWebp(pdf, join(out, "cover.webp"));
    document.cover = { uri: `fixture:${dir}/cover.webp`, ...cover };
    files.push("cover.webp");
    document.pageCount = (await pdfPageCount(pdf)) ?? document.pageCount;

    await writeFile(join(out, "document.json"), `${JSON.stringify(document)}\n`);
    const source = document.source.kind === "arxiv" ? document.source : null;
    return {
        arxivId,
        version: source?.version ?? null,
        dir,
        title: document.title,
        byline: document.byline,
        license: source?.license ?? "none",
        htmlUrl: source?.htmlUrl ?? "",
        pageCount: document.pageCount,
        spokenWords: spokenWords(document),
        categories: source?.categories ?? [],
        files,
    };
}

function indexSource(papers: FixturePaper[]): string {
    const documents = papers
        .map((p) => `    "${p.arxivId}": () => require("./papers/${p.dir}/document.json"),`)
        .join("\n");
    const images = papers
        .flatMap((p) =>
            p.files
                .filter((f) => f.endsWith(".webp"))
                .map((f) => `    "${p.dir}/${f}": require("./papers/${p.dir}/${f}"),`),
        )
        .join("\n");
    return `// Generated by scripts/build-demo.ts. Development builds only; never edit by hand.

export const MANIFEST: unknown = require("./manifest.json");

export const DOCUMENTS: Record<string, () => unknown> = {
${documents}
};

/** \`fixture:<dir>/<file>\` image refs to bundled assets. */
export const IMAGES: Record<string, number> = {
${images}
};
`;
}

async function previousPapers(): Promise<FixturePaper[]> {
    const path = join(OUT, "manifest.json");
    if (!existsSync(path)) return [];
    const manifest = JSON.parse(await readFile(path, "utf8")) as Partial<Manifest>;
    return (manifest.papers ?? []).filter(
        (p) => typeof p.dir === "string" && Array.isArray(p.files),
    );
}

async function main(): Promise<void> {
    const { values } = parseArgs({
        options: { refresh: { type: "boolean", default: false }, only: { type: "string" } },
    });
    checkTools();
    const wanted = new Map<string, string | null>();
    for (const account of DEMO_ACCOUNTS) {
        for (const paper of account.papers) wanted.set(paper.arxivId, paper.version ?? null);
    }
    if (values.only !== undefined && !wanted.has(values.only)) {
        throw new Error(`${values.only} isn't in scripts/demo-manifest.ts.`);
    }
    const cache = new DownloadCache(CACHE, { refresh: values.refresh });
    const built = new Map<string, FixturePaper>();
    if (values.only !== undefined) {
        for (const paper of await previousPapers()) built.set(paper.arxivId, paper);
    }
    const failures: string[] = [];
    for (const [arxivId, version] of wanted) {
        if (values.only !== undefined && values.only !== arxivId) continue;
        console.log(`${arxivId}${version ?? ""}`);
        try {
            const paper = await buildPaper(cache, arxivId, version);
            built.set(arxivId, paper);
            console.log(
                `  ${paper.title}: ${paper.files.length - 2} figures, ${paper.pageCount ?? "?"} pages, ${paper.spokenWords} spoken words`,
            );
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            failures.push(`${arxivId}: ${reason}`);
            console.error(`  failed: ${reason}`);
        }
    }
    if (failures.length > 0) {
        throw new Error(
            `Nothing was written to the manifest, because these failed:\n${failures.join("\n")}`,
        );
    }

    const papers = [...wanted.keys()]
        .map((id) => built.get(id))
        .filter((p): p is FixturePaper => p !== undefined);
    const problems = await checkManifest(DEMO_ACCOUNTS, async (arxivId) => {
        const paper = built.get(arxivId);
        if (paper === undefined) return null;
        return JSON.parse(
            await readFile(join(OUT, "papers", paper.dir, "document.json"), "utf8"),
        ) as Document;
    });
    for (const problem of problems) console.warn(`  manifest: ${problem}`);

    // Folders of papers no longer in the manifest are removed.
    const keep = new Set(papers.map((p) => p.dir));
    const existing = existsSync(join(OUT, "papers")) ? await readdir(join(OUT, "papers")) : [];
    for (const dir of existing) {
        if (!keep.has(dir)) await rm(join(OUT, "papers", dir), { recursive: true, force: true });
    }

    const manifest: Manifest = {
        builtAt: new Date().toISOString(),
        accounts: DEMO_ACCOUNTS,
        papers,
    };
    await writeFile(join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 4)}\n`);
    await writeFile(join(OUT, "index.ts"), indexSource(papers));
    console.log(
        `Wrote ${papers.length} papers to apps/app/fixtures/demo (${cache.downloads} downloads, the rest from the cache).`,
    );
    if (problems.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
