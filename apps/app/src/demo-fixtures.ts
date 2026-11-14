import type { Document } from "@readaloud/core/document";

/**
 * The demo accounts and their papers, from `fixtures/demo/` (built by `pnpm demo:build`).
 * Development builds only: the require sits inside `if (__DEV__)`, which Metro removes from a
 * release bundle together with everything it would load.
 */

export type DemoPlan = "free" | "trial" | "active" | "expired";

export type DemoPaper = {
    arxivId: string;
    folder: string | null;
    progress: number;
    sectionsOff?: string[];
    favourite?: boolean;
    addedDaysAgo: number;
    notes?: { nearText: string; body: string }[];
};

export type DemoAccount = {
    key: "researcher" | "systems" | "maths" | "new";
    email: string;
    name: string | null;
    plan: DemoPlan;
    planDays?: number;
    folders: string[];
    papers: DemoPaper[];
    settings: { voiceId: string; speed: number; theme: "system" | "light" | "dark" };
};

export type FixturePaper = {
    arxivId: string;
    dir: string;
    title: string;
    pageCount: number | null;
};

export type DemoFixtures = {
    accounts: DemoAccount[];
    papers: FixturePaper[];
    /** The paper's parsed document with id "fixture", or null when it isn't in the fixtures. */
    document(arxivId: string): Document | null;
    /** The bundled asset for a `fixture:<dir>/<file>` image ref. */
    image(uri: string): number | null;
};

type FixtureModule = {
    MANIFEST: unknown;
    DOCUMENTS: Record<string, () => unknown>;
    IMAGES: Record<string, number>;
};

function load(module: FixtureModule): DemoFixtures {
    const manifest = module.MANIFEST as { accounts: DemoAccount[]; papers: FixturePaper[] };
    return {
        accounts: manifest.accounts,
        papers: manifest.papers,
        document: (arxivId) => {
            const loader = module.DOCUMENTS[arxivId];
            return loader === undefined ? null : (loader() as Document);
        },
        image: (uri) => module.IMAGES[uri.replace(/^fixture:/, "")] ?? null,
    };
}

let fixtures: DemoFixtures | null = null;
if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- dev-only, see above
    fixtures = load(require("../fixtures/demo/index.ts") as FixtureModule);
}

export const demoFixtures: DemoFixtures | null = fixtures;

/** The demo account an email belongs to, in development builds. */
export function demoAccountFor(email: string): DemoAccount | null {
    const normal = email.trim().toLowerCase();
    return demoFixtures?.accounts.find((account) => account.email === normal) ?? null;
}
