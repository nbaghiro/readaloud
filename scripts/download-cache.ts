import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Fetcher } from "@readaloud/arxiv/request";

/**
 * Downloads for the demo build, kept in `scripts/.cache/<paper>/` so a rerun downloads nothing.
 * Uncached requests are spaced three seconds apart and name the project, as arXiv asks.
 */

export const USER_AGENT =
    "readaloud-demo-build/1.0 (GalleoApp, Inc.; builds development fixtures from a few papers)";

const PAUSE_MS = 3000;

function slug(url: string): string {
    const readable = url
        .replace(/^https?:\/\//, "")
        .replace(/[^a-zA-Z0-9.]+/g, "_")
        .slice(0, 80);
    const hash = createHash("sha1").update(url).digest("hex").slice(0, 8);
    return `${readable}-${hash}`;
}

export class DownloadCache {
    private lastRequest = 0;
    private readonly root: string;
    private readonly refresh: boolean;
    downloads = 0;

    constructor(root: string, options: { refresh: boolean }) {
        this.root = root;
        this.refresh = options.refresh;
    }

    private async pace(): Promise<void> {
        const wait = this.lastRequest + PAUSE_MS - Date.now();
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        this.lastRequest = Date.now();
    }

    private async get(url: string): Promise<Response> {
        await this.pace();
        this.downloads += 1;
        try {
            return await fetch(url, {
                headers: { "User-Agent": USER_AGENT },
                redirect: "follow",
                signal: AbortSignal.timeout(90_000),
            });
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(
                `Couldn't reach ${url} (${reason}). Check the connection and run it again.`,
                { cause: error },
            );
        }
    }

    /** A fetch function for text that answers from the cache, keeping each status too. */
    fetcher(paper: string): Fetcher {
        return async (url) => {
            const dir = join(this.root, paper);
            const base = join(dir, slug(url));
            if (!this.refresh && existsSync(`${base}.body`)) {
                const status = Number(await readFile(`${base}.status`, "utf8"));
                const body = await readFile(`${base}.body`, "utf8");
                return { status, text: async () => body };
            }
            const response = await this.get(url);
            const body = await response.text();
            await mkdir(dir, { recursive: true });
            if (response.status < 500 && response.status !== 429) {
                await writeFile(`${base}.body`, body);
                await writeFile(`${base}.status`, String(response.status));
            }
            return { status: response.status, text: async () => body };
        };
    }

    /** A binary download saved under the paper's folder, returning its path. */
    async file(url: string, paper: string, name: string): Promise<string> {
        const dir = join(this.root, paper);
        const path = join(dir, name);
        if (!this.refresh && existsSync(path)) return path;
        const response = await this.get(url);
        if (response.status !== 200) {
            throw new Error(`${url} answered ${response.status}.`);
        }
        await mkdir(dir, { recursive: true });
        await writeFile(path, Buffer.from(await response.arrayBuffer()));
        return path;
    }
}
