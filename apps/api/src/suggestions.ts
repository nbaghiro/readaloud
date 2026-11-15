import type { LibraryItem, Progress, ReadingSettings } from "@readaloud/core/library-sync";
import {
    rankSuggestions,
    withoutVersion,
    type SuggestionSignals,
} from "@readaloud/core/suggestion-ranking";
import type { Suggestion } from "@readaloud/core/suggestions";
import { and, eq, isNull, sql as raw } from "drizzle-orm";
import { Hono } from "hono";
import { requireAccount } from "./accounts.ts";
import { db, records, suggestionSignals } from "./db.ts";
import { ApiError } from "./http.ts";
import { SUGGESTION_CATALOGUE } from "./suggestion-catalogue.ts";

/**
 * Suggestions: the curated catalogue ranked by core's `rankSuggestions` against what the account's
 * own data says: its library and progress from the synced records, the onboarding topics from its
 * settings record, and its dismissals and adds from `suggestion_signals`. Serving a list counts an
 * impression for each paper in it, for whatever replaces this ranking later.
 */

export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 100;

const UNKNOWN = "That paper isn't one of your suggestions.";

export async function signalsFor(accountId: string): Promise<SuggestionSignals> {
    const rows = await db
        .select({ kind: records.kind, data: records.data })
        .from(records)
        .where(and(eq(records.accountId, accountId), isNull(records.deletedAt)));
    const progress = new Map<string, Progress>();
    const items: LibraryItem[] = [];
    let topics: string[] = [];
    for (const row of rows) {
        if (row.kind === "item") items.push(row.data as LibraryItem);
        if (row.kind === "progress") {
            const entry = row.data as Progress;
            progress.set(entry.id, entry);
        }
        if (row.kind === "settings") topics = (row.data as ReadingSettings).topics ?? [];
    }
    const signals = await db
        .select()
        .from(suggestionSignals)
        .where(eq(suggestionSignals.accountId, accountId));
    return {
        topics,
        library: items.map((item) => {
            const entry = progress.get(item.id);
            return {
                arxivId: item.arxivId,
                categories: item.categories,
                listened: entry !== undefined && (entry.fraction > 0 || entry.listenedMs > 0),
                finished: entry?.finishedAt != null,
            };
        }),
        dismissed: signals.filter((s) => s.dismissedAt !== null).map((s) => s.arxivId),
        added: signals.filter((s) => s.addedAt !== null).map((s) => s.arxivId),
    };
}

async function recordShown(accountId: string, list: readonly Suggestion[]): Promise<void> {
    if (list.length === 0) return;
    const now = Date.now();
    await db
        .insert(suggestionSignals)
        .values(
            list.map((s) => ({
                accountId,
                arxivId: s.arxivId,
                shownCount: 1,
                firstShownAt: now,
                lastShownAt: now,
            })),
        )
        .onConflictDoUpdate({
            target: [suggestionSignals.accountId, suggestionSignals.arxivId],
            set: {
                shownCount: raw`${suggestionSignals.shownCount} + 1`,
                lastShownAt: now,
            },
        });
}

function catalogued(id: string): string {
    const arxivId = withoutVersion(id);
    if (!SUGGESTION_CATALOGUE.some((c) => withoutVersion(c.arxivId) === arxivId)) {
        throw new ApiError(404, "not_found", UNKNOWN);
    }
    return arxivId;
}

async function mark(
    accountId: string,
    arxivId: string,
    field: "dismissedAt" | "addedAt",
): Promise<void> {
    const now = Date.now();
    await db
        .insert(suggestionSignals)
        .values({ accountId, arxivId, [field]: now })
        .onConflictDoUpdate({
            target: [suggestionSignals.accountId, suggestionSignals.arxivId],
            set: { [field]: now },
        });
}

export const suggestionRoutes = new Hono();

suggestionRoutes.get("/v1/suggestions", async (c) => {
    const account = await requireAccount(c);
    const asked = Number(c.req.query("limit") ?? DEFAULT_LIMIT);
    const limit = Number.isInteger(asked) ? Math.min(MAX_LIMIT, Math.max(1, asked)) : DEFAULT_LIMIT;
    const list = rankSuggestions(SUGGESTION_CATALOGUE, await signalsFor(account.id), limit);
    await recordShown(account.id, list);
    return c.json({ suggestions: list });
});

// Old-style arXiv ids hold a slash ("math/0303109"), so the id takes the rest of the path.
suggestionRoutes.post("/v1/suggestions/:id{.+}/dismiss", async (c) => {
    const account = await requireAccount(c);
    await mark(account.id, catalogued(c.req.param("id")), "dismissedAt");
    return c.body(null, 204);
});

suggestionRoutes.post("/v1/suggestions/:id{.+}/add", async (c) => {
    const account = await requireAccount(c);
    await mark(account.id, catalogued(c.req.param("id")), "addedAt");
    return c.body(null, 204);
});
