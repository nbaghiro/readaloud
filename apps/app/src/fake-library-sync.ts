import type { Document } from "@readaloud/core/document";
import type {
    Folder,
    LibraryItem,
    LibrarySyncService,
    Note,
    Progress,
    ReadingSettings,
    RecordKind,
    SyncRecord,
} from "@readaloud/core/library-sync";
import { findSentenceId, noteQuote } from "@readaloud/core/note-quote";
import { documentWords, sentenceAtFraction, timeline } from "@readaloud/core/progress";
import { withDefaults } from "@readaloud/core/reading-settings";
import { defaultSelection, selectionWithout } from "@readaloud/core/sections";
import { ServiceError } from "@readaloud/core/service-error";
import {
    acceptsIncoming,
    latestPerRecord,
    mergeItemPush,
    PULL_PAGE_SIZE,
} from "@readaloud/core/sync-merge";
import { durationMs } from "@readaloud/core/timing";
import type { SQLiteDatabase } from "expo-sqlite";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { authorize, call, nextSeq, serverDocumentFile } from "./fake-server.ts";
import { newId } from "./ids.ts";

const DAY = 86_400_000;
const HOUR = 3_600_000;

type RecordRow = {
    kind: SyncRecord["kind"];
    id: string;
    data_json: string;
    seq: number;
    updated_at: number;
    deleted_at: number | null;
};

function toRecord(row: RecordRow): SyncRecord {
    const data: unknown = JSON.parse(row.data_json);
    return {
        kind: row.kind,
        id: row.id,
        updatedAt: row.updated_at,
        deletedAt: row.deleted_at,
        // Items stored before categories and body revisions were kept get empty ones.
        data:
            row.kind === "item" ? { categories: [], bodyRevision: "", ...(data as object) } : data,
    } as SyncRecord;
}

/** Stores a record unless a newer version is kept. Returns false when it was rejected. */
export async function putServerRecord(
    db: SQLiteDatabase,
    accountId: string,
    record: SyncRecord,
): Promise<boolean> {
    const stored = await db.getFirstAsync<{ updated_at: number }>(
        "SELECT updated_at FROM server_records WHERE account_id = ? AND kind = ? AND id = ?",
        accountId,
        record.kind,
        record.id,
    );
    if (!acceptsIncoming(stored?.updated_at ?? null, record.updatedAt)) return false;
    return writeServerRecord(db, accountId, record);
}

async function writeServerRecord(
    db: SQLiteDatabase,
    accountId: string,
    record: SyncRecord,
): Promise<boolean> {
    const seq = await nextSeq(db, accountId);
    await db.runAsync(
        `INSERT INTO server_records (account_id, kind, id, data_json, seq, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (account_id, kind, id) DO UPDATE SET
            data_json = excluded.data_json, seq = excluded.seq,
            updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
        accountId,
        record.kind,
        record.id,
        JSON.stringify(record.data),
        seq,
        Date.now(),
        record.updatedAt,
        record.deletedAt,
    );
    return true;
}

/** Live library items for an account: the plan's document limit counts these. */
export async function countServerItems(db: SQLiteDatabase, accountId: string): Promise<number> {
    const row = await db.getFirstAsync<{ n: number }>(
        "SELECT COUNT(*) AS n FROM server_records WHERE account_id = ? AND kind = 'item' AND deleted_at IS NULL",
        accountId,
    );
    return row?.n ?? 0;
}

/** The live item for an arXiv paper already in the library, if any. */
export async function findServerItemByArxiv(
    db: SQLiteDatabase,
    accountId: string,
    arxivId: string,
): Promise<LibraryItem | null> {
    const rows = await db.getAllAsync<{ data_json: string }>(
        "SELECT data_json FROM server_records WHERE account_id = ? AND kind = 'item' AND deleted_at IS NULL",
        accountId,
    );
    for (const row of rows) {
        const item = JSON.parse(row.data_json) as LibraryItem;
        if (item.arxivId === arxivId) return item;
    }
    return null;
}

/** Records where a document body comes from: a bundled fixture or a file the fake wrote. */
export async function putServerDocument(
    db: SQLiteDatabase,
    accountId: string,
    documentId: string,
    source: string,
): Promise<void> {
    const now = Date.now();
    await db.runAsync(
        `INSERT OR REPLACE INTO server_documents (account_id, id, source, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, NULL)`,
        accountId,
        documentId,
        source,
        now,
        now,
    );
}

function record<K extends SyncRecord["kind"]>(
    kind: K,
    id: string,
    data: Extract<SyncRecord, { kind: K }>["data"],
    updatedAt: number,
): SyncRecord {
    return { kind, id, updatedAt, deletedAt: null, data } as SyncRecord;
}

/** The library item for a document the account has just added. */
export function itemFor(doc: Document, documentId: string, now: number): LibraryItem {
    return {
        id: documentId,
        title: doc.title,
        byline: doc.byline,
        sourceKind: doc.source.kind,
        arxivId: doc.source.kind === "arxiv" ? doc.source.arxivId : null,
        folderId: null,
        coverUri: doc.cover?.uri ?? null,
        pageCount: doc.pageCount,
        spokenWords: documentWords(doc, defaultSelection(doc), withDefaults(null).skip),
        addedAt: now,
        favourite: false,
        categories: doc.source.kind === "arxiv" ? doc.source.categories : [],
        bodyRevision: bodyRevision(doc),
    };
}

/** The fake's body revision: the model version and, for arXiv, the paper's version. */
export function bodyRevision(doc: Document): string {
    const version = doc.source.kind === "arxiv" ? (doc.source.version ?? "") : "";
    return `${doc.modelVersion}${version}`;
}

/**
 * A new account's first records. A demo account gets its folders, papers, progress, notes and
 * settings from the fixtures, with times relative to now so the library looks recent. Papers
 * missing from the fixtures are left out.
 */
export async function seedAccount(
    db: SQLiteDatabase,
    accountId: string,
    demo: DemoAccount | null,
): Promise<void> {
    const now = Date.now();
    const records: SyncRecord[] = [];
    const settings: ReadingSettings = withDefaults(
        demo === null
            ? null
            : {
                  voiceId: demo.settings.voiceId,
                  speed: demo.settings.speed,
                  theme: demo.settings.theme,
                  topics: demo.key === "new" ? [] : ["papers"],
                  onboarded: demo.key !== "new",
              },
    );
    records.push(record("settings", "settings", settings, now));

    const folders = new Map<string, string>();
    for (const [position, name] of (demo?.folders ?? []).entries()) {
        const folder: Folder = { id: newId(), name, position };
        folders.set(name, folder.id);
        records.push(record("folder", folder.id, folder, now));
    }

    for (const paper of demo?.papers ?? []) {
        const doc = demoFixtures?.document(paper.arxivId);
        if (doc === null || doc === undefined) continue;
        const documentId = newId();
        const addedAt = now - paper.addedDaysAgo * DAY;
        await putServerDocument(db, accountId, documentId, `fixture:${paper.arxivId}`);
        const item: LibraryItem = {
            ...itemFor(doc, documentId, addedAt),
            folderId: paper.folder === null ? null : (folders.get(paper.folder) ?? null),
            favourite: paper.favourite ?? false,
        };
        records.push(record("item", documentId, item, addedAt));

        const selection = selectionWithout(doc, paper.sectionsOff ?? []);
        if (paper.progress > 0 || (paper.sectionsOff?.length ?? 0) > 0) {
            const line = timeline(doc, selection, settings.skip);
            const finished = paper.progress >= 1;
            const at = finished
                ? (line.entries.at(-1) ?? null)
                : sentenceAtFraction(line, paper.progress);
            const lastOpenedAt =
                now - Math.min(paper.addedDaysAgo * DAY, (paper.addedDaysAgo + 1) * 5 * HOUR);
            const progress: Progress = {
                id: documentId,
                at: at && {
                    sectionId: at.sectionId,
                    blockId: at.blockId,
                    sentenceId: at.sentenceId,
                },
                fraction: Math.min(1, paper.progress),
                listenedMs: Math.round(
                    durationMs(line.totalWords * paper.progress, settings.speed),
                ),
                sections: selection,
                lastOpenedAt,
                finishedAt: finished ? lastOpenedAt : null,
            };
            records.push(record("progress", documentId, progress, lastOpenedAt));
        }

        for (const wanted of paper.notes ?? []) {
            const sentenceId = findSentenceId(doc, wanted.nearText);
            const quote = sentenceId === null ? null : noteQuote(doc, sentenceId);
            if (quote === null) continue;
            const note: Note = { id: newId(), documentId, ...quote, body: wanted.body };
            records.push(record("note", note.id, note, addedAt + HOUR));
        }
    }
    for (const seeded of records) await putServerRecord(db, accountId, seeded);
}

const GONE = "This paper is no longer in your library.";

/** A pushed item keeps the server's own fields; only the person's are taken from the push. */
async function owned(
    db: SQLiteDatabase,
    accountId: string,
    incoming: SyncRecord,
): Promise<SyncRecord> {
    if (incoming.kind !== "item") return incoming;
    const row = await db.getFirstAsync<{ data_json: string }>(
        "SELECT data_json FROM server_records WHERE account_id = ? AND kind = 'item' AND id = ?",
        accountId,
        incoming.id,
    );
    const stored = row === null ? null : (JSON.parse(row.data_json) as LibraryItem);
    return { ...incoming, data: mergeItemPush(stored, incoming.data) };
}

export const fakeLibrarySync: LibrarySyncService = {
    pull: (cursor) =>
        call(async (db) => {
            const { accountId } = await authorize(db);
            const after = cursor === null ? 0 : Number(cursor);
            const top = await db.getFirstAsync<{ seq: number | null }>(
                "SELECT MAX(seq) AS seq FROM server_records WHERE account_id = ?",
                accountId,
            );
            if (!Number.isInteger(after) || after < 0 || after > (top?.seq ?? 0)) {
                throw new ServiceError(
                    "conflict",
                    "Your library needs to be loaded again from the start.",
                );
            }
            const rows = await db.getAllAsync<RecordRow>(
                `SELECT kind, id, data_json, seq, updated_at, deleted_at FROM server_records
                 WHERE account_id = ? AND seq > ? ORDER BY seq LIMIT ?`,
                accountId,
                after,
                PULL_PAGE_SIZE + 1,
            );
            const page = rows.slice(0, PULL_PAGE_SIZE);
            const last = page.at(-1)?.seq ?? after;
            return {
                records: page.map(toRecord),
                cursor: String(last),
                more: rows.length > PULL_PAGE_SIZE,
            };
        }),

    push: (records) =>
        call(async (db) => {
            const { accountId } = await authorize(db);
            const rejected: { kind: RecordKind; id: string }[] = [];
            await db.withTransactionAsync(async () => {
                for (const incoming of latestPerRecord(records)) {
                    if (
                        !(await putServerRecord(
                            db,
                            accountId,
                            await owned(db, accountId, incoming),
                        ))
                    )
                        rejected.push({ kind: incoming.kind, id: incoming.id });
                }
            });
            return { rejected };
        }),

    getDocument: (id, options) =>
        call(async (db) => {
            const { accountId } = await authorize(db);
            const row = await db.getFirstAsync<{ source: string }>(
                "SELECT source FROM server_documents WHERE account_id = ? AND id = ? AND deleted_at IS NULL",
                accountId,
                id,
            );
            const item = await db.getFirstAsync<{ deleted_at: number | null }>(
                "SELECT deleted_at FROM server_records WHERE account_id = ? AND kind = 'item' AND id = ?",
                accountId,
                id,
            );
            if (row === null || item === null || item.deleted_at !== null) {
                throw new ServiceError("not_found", GONE);
            }
            let doc: Document | null = null;
            if (row.source.startsWith("fixture:")) {
                doc = demoFixtures?.document(row.source.slice("fixture:".length)) ?? null;
            } else if (row.source.startsWith("file:")) {
                const file = serverDocumentFile(accountId, id);
                doc = file.exists ? (JSON.parse(await file.text()) as Document) : null;
            }
            if (doc === null) throw new ServiceError("not_found", GONE);
            if (doc.modelVersion !== options.modelVersion) {
                throw new ServiceError(
                    "needs_update",
                    "This paper needs a newer version of the app. Update it from the App Store to open it.",
                );
            }
            return { ...doc, id };
        }),
};
