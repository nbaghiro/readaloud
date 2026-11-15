import type {
    LibraryItem,
    PullResult,
    PushResult,
    RecordKind,
    SyncRecord,
} from "@readaloud/core/library-sync";
import {
    acceptsIncoming,
    latestPerRecord,
    mergeItemPush,
    PULL_PAGE_SIZE,
} from "@readaloud/core/sync-merge";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { requireAccount } from "./accounts.ts";
import { itemWithUrls } from "./assets.ts";
import { accounts, db, records, type Db, type Tx } from "./db.ts";
import { ApiError, body } from "./http.ts";

/**
 * Library sync: every record write takes the account's next sequence number, so a pull from a
 * cursor sees each change once, deletions included. Last writer wins by the phone's `updatedAt`.
 */

const RELOAD = "Your library needs to be loaded again from the start.";

type RecordRow = typeof records.$inferSelect;

export function toRecord(row: RecordRow): SyncRecord {
    const record = {
        kind: row.kind,
        id: row.id,
        updatedAt: row.updatedAt,
        deletedAt: row.deletedAt,
        data: row.data,
    } as SyncRecord;
    return record.kind === "item" ? { ...record, data: itemWithUrls(record.data) } : record;
}

/** The account's next sequence number, taken inside the caller's transaction. */
export async function nextSeq(tx: Tx, accountId: string): Promise<number> {
    const [row] = await tx
        .update(accounts)
        .set({ seq: sql`${accounts.seq} + 1` })
        .where(eq(accounts.id, accountId))
        .returning({ seq: accounts.seq });
    if (!row) throw new Error(`Account ${accountId} has no sequence`);
    return row.seq;
}

/** Writes a record with a new sequence number, replacing what was stored. */
export async function writeRecord(tx: Tx, accountId: string, record: SyncRecord): Promise<void> {
    const seq = await nextSeq(tx, accountId);
    const values = {
        data: record.data as Record<string, unknown>,
        seq,
        updatedAt: record.updatedAt,
        deletedAt: record.deletedAt,
    };
    await tx
        .insert(records)
        .values({ accountId, kind: record.kind, id: record.id, ...values })
        .onConflictDoUpdate({ target: [records.accountId, records.kind, records.id], set: values });
}

export async function storedRecord(
    tx: Db | Tx,
    accountId: string,
    kind: RecordKind,
    id: string,
): Promise<RecordRow | null> {
    const [row] = await tx
        .select()
        .from(records)
        .where(and(eq(records.accountId, accountId), eq(records.kind, kind), eq(records.id, id)));
    return row ?? null;
}

/** Live library items, which the free plan's document limit counts. */
export async function liveItems(tx: Db | Tx, accountId: string): Promise<LibraryItem[]> {
    const rows = await tx
        .select({ data: records.data })
        .from(records)
        .where(
            and(
                eq(records.accountId, accountId),
                eq(records.kind, "item"),
                isNull(records.deletedAt),
            ),
        );
    return rows.map((row) => row.data as LibraryItem);
}

const KINDS = ["item", "folder", "progress", "note", "settings"] as const;

const IncomingRecord = z.object({
    kind: z.enum(KINDS),
    id: z.string().min(1).max(200),
    updatedAt: z.number().int().nonnegative(),
    deletedAt: z.number().int().nonnegative().nullable(),
    data: z.record(z.string(), z.unknown()),
});

export const libraryRoutes = new Hono();

libraryRoutes.get("/v1/library/changes", async (c) => {
    const account = await requireAccount(c);
    const raw = c.req.query("cursor");
    const after = raw === undefined || raw === "" ? 0 : Number(raw);
    if (!Number.isSafeInteger(after) || after < 0 || after > account.seq) {
        throw new ApiError(409, "conflict", RELOAD);
    }
    const rows = await db
        .select()
        .from(records)
        .where(and(eq(records.accountId, account.id), gt(records.seq, after)))
        .orderBy(asc(records.seq))
        .limit(PULL_PAGE_SIZE + 1);
    const page = rows.slice(0, PULL_PAGE_SIZE);
    const result: PullResult = {
        records: page.map(toRecord),
        cursor: String(page.at(-1)?.seq ?? after),
        more: rows.length > PULL_PAGE_SIZE,
    };
    return c.json(result);
});

libraryRoutes.post("/v1/library/changes", async (c) => {
    const account = await requireAccount(c);
    const input = await body(c, z.object({ records: z.array(IncomingRecord).max(1000) }));
    const rejected: PushResult["rejected"] = [];
    await db.transaction(async (tx) => {
        for (const incoming of latestPerRecord(input.records as SyncRecord[])) {
            const stored = await storedRecord(tx, account.id, incoming.kind, incoming.id);
            const settingsId = incoming.kind === "settings" && incoming.id !== "settings";
            // Items are made by the server; a push can only change the person's fields of one.
            const unknownItem = incoming.kind === "item" && stored === null;
            if (
                settingsId ||
                unknownItem ||
                !acceptsIncoming(stored?.updatedAt ?? null, incoming.updatedAt)
            ) {
                rejected.push({ kind: incoming.kind, id: incoming.id });
                continue;
            }
            const record: SyncRecord =
                incoming.kind === "item" && stored !== null
                    ? {
                          ...incoming,
                          data: mergeItemPush(stored.data as LibraryItem, incoming.data),
                      }
                    : incoming;
            await writeRecord(tx, account.id, record);
        }
    });
    const result: PushResult = { rejected };
    return c.json(result);
});
