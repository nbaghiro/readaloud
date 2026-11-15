/**
 * The test accounts `pnpm seed` creates as regular accounts, and the arXiv papers they hold.
 * `tools/build-papers.ts` fetches and parses these papers into `papers/`. Licences were checked
 * against arXiv's OAI-PMH metadata on 13 November 2026. The emails sign in with the fixed code
 * when they're listed in REVIEW_EMAILS (see `.env.example`).
 */

export type TestPaper = {
    arxivId: string;
    /** Pins a version when the latest one has no readable HTML. */
    version?: string;
    folder: string | null;
    /** Share of spoken words already heard, 0 to 1. 1 means finished. */
    progress: number;
    /** Section titles to switch off, matched case-insensitively. */
    sectionsOff?: string[];
    favourite?: boolean;
    /** Days before the seed runs that the paper was added, for "Recently added". */
    addedDaysAgo: number;
    notes?: { nearText: string; body: string }[];
};

export type TestAccount = {
    email: string;
    name: string | null;
    plan: "free" | "trial" | "active" | "expired";
    /** For a trial, how many days in it is; for expired, how many days ago it ended. */
    planDays?: number;
    /** False for an account that hasn't been through onboarding yet. */
    onboarded: boolean;
    folders: string[];
    papers: TestPaper[];
    settings: {
        voiceId: string;
        speed: number;
        theme: "system" | "light" | "dark";
        /** Field ids from core's `fields.ts`, as onboarding would have set them. */
        fields: string[];
    };
};

export const TEST_ACCOUNTS: TestAccount[] = [
    {
        email: "amara.okafor@example.org",
        name: "Amara Okafor",
        plan: "trial",
        onboarded: true,
        planDays: 2,
        folders: ["Reading group, week 9", "Thesis: related work"],
        settings: {
            voiceId: "theo",
            speed: 1.6,
            theme: "system",
            fields: ["language", "machine-learning"],
        },
        papers: [
            {
                arxivId: "2312.00752",
                folder: "Thesis: related work",
                progress: 0.42,
                addedDaysAgo: 1,
                favourite: true,
                notes: [
                    {
                        nearText: "selection mechanism",
                        body: "Compare with the gating in the related-work table.",
                    },
                ],
            },
            {
                arxivId: "1706.03762",
                folder: "Reading group, week 9",
                progress: 1,
                addedDaysAgo: 9,
            },
            {
                arxivId: "2106.09685",
                folder: "Thesis: related work",
                progress: 0.15,
                addedDaysAgo: 3,
                sectionsOff: ["Related Works"],
            },
            {
                arxivId: "2006.11239",
                folder: "Reading group, week 9",
                progress: 0.68,
                addedDaysAgo: 6,
                notes: [{ nearText: "variational bound", body: "Ask about the weighting." }],
            },
            { arxivId: "2203.15556", folder: "Thesis: related work", progress: 0, addedDaysAgo: 2 },
            { arxivId: "2307.09288", folder: null, progress: 0.05, addedDaysAgo: 12 },
        ],
    },
    {
        email: "daniel.brandt@example.org",
        name: "Daniel Brandt",
        plan: "active",
        onboarded: true,
        folders: ["Systems", "Inference serving"],
        settings: {
            voiceId: "maren",
            speed: 2.2,
            theme: "dark",
            fields: ["systems", "machine-learning"],
        },
        papers: [
            { arxivId: "2205.14135", folder: "Systems", progress: 1, addedDaysAgo: 20 },
            { arxivId: "2307.08691", folder: "Systems", progress: 0.55, addedDaysAgo: 4 },
            {
                arxivId: "2309.06180",
                folder: "Inference serving",
                progress: 0.3,
                addedDaysAgo: 2,
                favourite: true,
                notes: [{ nearText: "fragmentation", body: "Measure this on our cluster." }],
            },
            { arxivId: "1910.02054", folder: "Systems", progress: 0, addedDaysAgo: 7 },
            {
                arxivId: "2211.05102",
                folder: "Inference serving",
                progress: 0.8,
                addedDaysAgo: 5,
            },
        ],
    },
    {
        email: "mei.sato@example.org",
        name: "Mei Sato",
        plan: "expired",
        onboarded: true,
        planDays: 3,
        folders: ["Convex optimisation", "Geometry"],
        settings: {
            voiceId: "priya",
            speed: 1.2,
            theme: "light",
            fields: ["mathematics", "machine-learning"],
        },
        papers: [
            {
                // v9 replaced the source with an included PDF, so its HTML has no text; v8 has it.
                arxivId: "1412.6980",
                version: "v8",
                folder: "Convex optimisation",
                progress: 0.6,
                addedDaysAgo: 8,
                notes: [{ nearText: "bias correction", body: "Work through the proof." }],
            },
            {
                arxivId: "1806.07366",
                folder: "Convex optimisation",
                progress: 0.25,
                addedDaysAgo: 3,
            },
            { arxivId: "math/0211159", folder: "Geometry", progress: 0.1, addedDaysAgo: 14 },
            { arxivId: "1512.03385", folder: null, progress: 0, addedDaysAgo: 1 },
        ],
    },
    {
        email: "leo.martin@example.org",
        name: null,
        plan: "free",
        onboarded: false,
        folders: [],
        settings: { voiceId: "theo", speed: 1, theme: "system", fields: [] },
        papers: [],
    },
];
