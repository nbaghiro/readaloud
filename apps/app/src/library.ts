import type { SentenceRef } from "@readaloud/core/document";
import type { IngestJob } from "@readaloud/core/ingest";
import type {
    Folder,
    LibraryItem,
    Note,
    Progress,
    ReadingSettings,
    SectionSelection,
    SourceKind,
    SyncRecord,
} from "@readaloud/core/library-sync";
import { withDefaults } from "@readaloud/core/reading-settings";
import { acceptsIncoming, recordKey } from "@readaloud/core/sync-merge";
import type { SQLiteDatabase } from "expo-sqlite";
import { useSyncExternalStore } from "react";
import { database } from "./database.ts";
import { newId } from "./ids.ts";

/**
 * The local copy of the signed-in account's library, read synchronously so screens render from
 * the phone, and the edits screens make. Every edit stamps `updated_at`; `src/sync.ts` pushes
 * rows whose `updated_at` is later than `synced_at` and applies pulled records here.
 */

// The store: a version that bumps on every change, and the account the hooks read.

let version = 0;
let accountId: string | null = null;
const listeners = new Set<() => void>();
const localChangeListeners = new Set<() => void>();
const cache = new Map<string, { version: number; value: unknown }>();

function notify(local: boolean): void {
    version += 1;
    for (const listener of listeners) listener();
    if (local) for (const listener of localChangeListeners) listener();
}

export function subscribeLibrary(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Called after each edit made on this phone, so sync can push it. */
export function onLocalChange(listener: () => void): () => void {
    localChangeListeners.add(listener);
    return () => localChangeListeners.delete(listener);
}

/** The account the library shows. Set by the session on sign-in, sign-out and restore. */
export function setLibraryAccount(id: string | null): void {
    accountId = id;
    cache.clear();
    notify(false);
}

export function libraryAccount(): string | null {
    return accountId;
}

function read<T>(key: string, query: (db: SQLiteDatabase, account: string) => T, empty: T): T {
    const account = accountId;
    // Snapshots must stay the same object until something changes, signed out included.
    const cacheKey = `${account ?? "-"}:${key}`;
    const hit = cache.get(cacheKey);
    if (hit !== undefined && hit.version === version) return hit.value as T;
    const value = account === null ? empty : query(database(), account);
    cache.set(cacheKey, { version, value });
    return value;
}

function useLibrary<T>(
    key: string,
    query: (db: SQLiteDatabase, account: string) => T,
    empty: T,
): T {
    return useSyncExternalStore(subscribeLibrary, () => read(key, query, empty));
}

// Rows and records.

type DocumentRow = {
    id: string;
    title: string;
    byline: string;
    source_kind: SourceKind;
    arxiv_id: string | null;
    folder_id: string | null;
    cover_uri: string | null;
    page_count: number | null;
    spoken_words: number;
    favourite: number;
    added_at: number;
    categories_json: string;
    body_revision: string;
    updated_at: number;
    deleted_at: number | null;
};
type FolderRow = {
    id: string;
    name: string;
    position: number;
    updated_at: number;
    deleted_at: number | null;
};
type ProgressRow = {
    document_id: string;
    section_id: string | null;
    block_id: string | null;
    sentence_id: string | null;
    fraction: number;
    listened_ms: number;
    sections_json: string;
    last_opened_at: number | null;
    finished_at: number | null;
    updated_at: number;
    deleted_at: number | null;
};
type NoteRow = {
    id: string;
    document_id: string;
    sentence_ids_json: string;
    quote: string;
    body: string;
    created_at: number;
    updated_at: number;
    deleted_at: number | null;
};
type SettingsRow = { value_json: string; updated_at: number; deleted_at: number | null };

export type LocalNote = Note & { createdAt: number; updatedAt: number };

function toItem(row: DocumentRow): LibraryItem {
    return {
        id: row.id,
        title: row.title,
        byline: row.byline,
        sourceKind: row.source_kind,
        arxivId: row.arxiv_id,
        folderId: row.folder_id,
        coverUri: row.cover_uri,
        pageCount: row.page_count,
        spokenWords: row.spoken_words,
        addedAt: row.added_at,
        favourite: row.favourite === 1,
        categories: JSON.parse(row.categories_json) as string[],
        bodyRevision: row.body_revision,
    };
}

function toFolder(row: FolderRow): Folder {
    return { id: row.id, name: row.name, position: row.position };
}

function toProgress(row: ProgressRow): Progress {
    const at: SentenceRef | null =
        row.section_id !== null && row.block_id !== null && row.sentence_id !== null
            ? { sectionId: row.section_id, blockId: row.block_id, sentenceId: row.sentence_id }
            : null;
    return {
        id: row.document_id,
        at,
        fraction: row.fraction,
        listenedMs: row.listened_ms,
        sections: JSON.parse(row.sections_json) as SectionSelection,
        lastOpenedAt: row.last_opened_at ?? 0,
        finishedAt: row.finished_at,
    };
}

function toNote(row: NoteRow): LocalNote {
    return {
        id: row.id,
        documentId: row.document_id,
        sentenceIds: JSON.parse(row.sentence_ids_json) as string[],
        quote: row.quote,
        body: row.body,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

// Queries.

const ITEMS =
    "SELECT * FROM documents WHERE account_id = ? AND deleted_at IS NULL ORDER BY added_at DESC";

export function libraryItems(): LibraryItem[] {
    return read(
        "items",
        (db, account) => db.getAllSync<DocumentRow>(ITEMS, account).map(toItem),
        [],
    );
}

export function useLibraryItems(): LibraryItem[] {
    return useLibrary(
        "items",
        (db, account) => db.getAllSync<DocumentRow>(ITEMS, account).map(toItem),
        [],
    );
}

export function useItem(id: string): LibraryItem | null {
    return useLibrary(
        `item:${id}`,
        (db, account) => {
            const row = db.getFirstSync<DocumentRow>(
                "SELECT * FROM documents WHERE account_id = ? AND id = ? AND deleted_at IS NULL",
                account,
                id,
            );
            return row === null ? null : toItem(row);
        },
        null,
    );
}

export function useFolders(): Folder[] {
    return useLibrary(
        "folders",
        (db, account) =>
            db
                .getAllSync<FolderRow>(
                    "SELECT * FROM folders WHERE account_id = ? AND deleted_at IS NULL ORDER BY position, name",
                    account,
                )
                .map(toFolder),
        [],
    );
}

const PROGRESS = "SELECT * FROM progress WHERE account_id = ? AND deleted_at IS NULL";

export function progressFor(documentId: string): Progress | null {
    return read(
        `progress:${documentId}`,
        (db, account) => {
            const row = db.getFirstSync<ProgressRow>(
                `${PROGRESS} AND document_id = ?`,
                account,
                documentId,
            );
            return row === null ? null : toProgress(row);
        },
        null,
    );
}

export function useProgress(documentId: string): Progress | null {
    return useSyncExternalStore(subscribeLibrary, () => progressFor(documentId));
}

/** Every progress record, most recently opened first: Home's Continue list reads this. */
export function useAllProgress(): Progress[] {
    return useLibrary(
        "progress",
        (db, account) =>
            db
                .getAllSync<ProgressRow>(`${PROGRESS} ORDER BY last_opened_at DESC`, account)
                .map(toProgress),
        [],
    );
}

export function useNotes(documentId: string): LocalNote[] {
    return useLibrary(
        `notes:${documentId}`,
        (db, account) =>
            db
                .getAllSync<NoteRow>(
                    "SELECT * FROM notes WHERE account_id = ? AND document_id = ? AND deleted_at IS NULL ORDER BY created_at",
                    account,
                    documentId,
                )
                .map(toNote),
        [],
    );
}

export function storedSettings(): ReadingSettings {
    return read(
        "settings",
        (db, account) => {
            const row = db.getFirstSync<SettingsRow>(
                "SELECT * FROM settings WHERE account_id = ?",
                account,
            );
            return withDefaults(
                row === null ? null : (JSON.parse(row.value_json) as ReadingSettings),
            );
        },
        withDefaults(null),
    );
}

export function useStoredSettings(): ReadingSettings {
    return useSyncExternalStore(subscribeLibrary, storedSettings);
}

// Edits made on this phone.

function requireAccount(): string {
    if (accountId === null) throw new Error("No account is signed in.");
    return accountId;
}

function edit(work: (db: SQLiteDatabase, account: string, now: number) => void): void {
    const account = requireAccount();
    const db = database();
    db.withTransactionSync(() => work(db, account, Date.now()));
    notify(true);
}

export function addFolder(name: string): Folder {
    const folder: Folder = { id: newId(), name: name.trim(), position: 0 };
    edit((db, account, now) => {
        const max = db.getFirstSync<{ n: number | null }>(
            "SELECT MAX(position) AS n FROM folders WHERE account_id = ? AND deleted_at IS NULL",
            account,
        );
        folder.position = (max?.n ?? -1) + 1;
        db.runSync(
            "INSERT INTO folders (id, account_id, name, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            folder.id,
            account,
            folder.name,
            folder.position,
            now,
            now,
        );
    });
    return folder;
}

export function renameFolder(id: string, name: string): void {
    edit((db, account, now) => {
        db.runSync(
            "UPDATE folders SET name = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            name.trim(),
            now,
            id,
            account,
        );
    });
}

/** Removes a folder; its papers stay in the library, outside any folder. */
export function deleteFolder(id: string): void {
    edit((db, account, now) => {
        db.runSync(
            "UPDATE folders SET deleted_at = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            now,
            now,
            id,
            account,
        );
        db.runSync(
            "UPDATE documents SET folder_id = NULL, updated_at = ? WHERE folder_id = ? AND account_id = ?",
            now,
            id,
            account,
        );
    });
}

export function moveToFolder(documentId: string, folderId: string | null): void {
    edit((db, account, now) => {
        db.runSync(
            "UPDATE documents SET folder_id = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            folderId,
            now,
            documentId,
            account,
        );
    });
}

export function setFavourite(documentId: string, favourite: boolean): void {
    edit((db, account, now) => {
        db.runSync(
            "UPDATE documents SET favourite = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            favourite ? 1 : 0,
            now,
            documentId,
            account,
        );
    });
}

/** Removes a paper with its progress and notes. The saved body is removed by the caller. */
export function removeDocument(documentId: string): void {
    edit((db, account, now) => {
        for (const sql of [
            "UPDATE documents SET deleted_at = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            "UPDATE progress SET deleted_at = ?, updated_at = ? WHERE document_id = ? AND account_id = ?",
            "UPDATE notes SET deleted_at = ?, updated_at = ? WHERE document_id = ? AND account_id = ? AND deleted_at IS NULL",
        ]) {
            db.runSync(sql, now, now, documentId, account);
        }
    });
}

export type ProgressPatch = {
    at?: SentenceRef | null;
    fraction?: number;
    /** Added to the listened time. */
    listenedMs?: number;
    sections?: SectionSelection;
    opened?: boolean;
    finished?: boolean;
};

/** Updates a paper's progress record, creating it on first use. */
export function saveProgress(documentId: string, patch: ProgressPatch): void {
    edit((db, account, now) => {
        const row = db.getFirstSync<ProgressRow>(
            "SELECT * FROM progress WHERE document_id = ? AND account_id = ?",
            documentId,
            account,
        );
        const current: Progress =
            row === null || row.deleted_at !== null
                ? {
                      id: documentId,
                      at: null,
                      fraction: 0,
                      listenedMs: 0,
                      sections: {},
                      lastOpenedAt: 0,
                      finishedAt: null,
                  }
                : toProgress(row);
        const at = patch.at === undefined ? current.at : patch.at;
        const next: Progress = {
            ...current,
            at,
            fraction: patch.fraction ?? current.fraction,
            listenedMs: current.listenedMs + Math.max(0, Math.round(patch.listenedMs ?? 0)),
            sections: patch.sections ?? current.sections,
            lastOpenedAt: patch.opened ? now : current.lastOpenedAt,
            finishedAt:
                patch.finished === undefined ? current.finishedAt : patch.finished ? now : null,
        };
        writeProgress(db, account, next, now, null);
    });
}

function writeProgress(
    db: SQLiteDatabase,
    account: string,
    progress: Progress,
    updatedAt: number,
    syncedAt: number | null,
): void {
    db.runSync(
        `INSERT INTO progress (document_id, account_id, section_id, block_id, sentence_id, fraction, listened_ms,
            sections_json, last_opened_at, finished_at, created_at, updated_at, deleted_at, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
         ON CONFLICT (document_id) DO UPDATE SET section_id = excluded.section_id, block_id = excluded.block_id,
            sentence_id = excluded.sentence_id, fraction = excluded.fraction, listened_ms = excluded.listened_ms,
            sections_json = excluded.sections_json, last_opened_at = excluded.last_opened_at,
            finished_at = excluded.finished_at, updated_at = excluded.updated_at, deleted_at = NULL,
            synced_at = COALESCE(excluded.synced_at, progress.synced_at)`,
        progress.id,
        account,
        progress.at?.sectionId ?? null,
        progress.at?.blockId ?? null,
        progress.at?.sentenceId ?? null,
        progress.fraction,
        progress.listenedMs,
        JSON.stringify(progress.sections),
        progress.lastOpenedAt,
        progress.finishedAt,
        updatedAt,
        updatedAt,
        syncedAt,
    );
}

export function addNote(
    documentId: string,
    sentenceIds: string[],
    quote: string,
    body = "",
): LocalNote {
    const now = Date.now();
    const note: LocalNote = {
        id: newId(),
        documentId,
        sentenceIds,
        quote,
        body,
        createdAt: now,
        updatedAt: now,
    };
    edit((db, account) => {
        db.runSync(
            `INSERT INTO notes (id, account_id, document_id, sentence_ids_json, quote, body, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            note.id,
            account,
            documentId,
            JSON.stringify(sentenceIds),
            quote,
            body,
            now,
            now,
        );
    });
    return note;
}

export function updateNote(id: string, body: string): void {
    edit((db, account, now) => {
        db.runSync(
            "UPDATE notes SET body = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            body,
            now,
            id,
            account,
        );
    });
}

export function deleteNote(id: string): void {
    edit((db, account, now) => {
        db.runSync(
            "UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ? AND account_id = ?",
            now,
            now,
            id,
            account,
        );
    });
}

export function writeSettings(patch: Partial<ReadingSettings>): ReadingSettings {
    const next = withDefaults({ ...storedSettings(), ...patch });
    edit((db, account, now) => writeSettingsRow(db, account, next, now, null));
    return next;
}

function writeSettingsRow(
    db: SQLiteDatabase,
    account: string,
    settings: ReadingSettings,
    updatedAt: number,
    syncedAt: number | null,
): void {
    db.runSync(
        `INSERT INTO settings (account_id, value_json, created_at, updated_at, synced_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (account_id) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at,
            deleted_at = NULL, synced_at = COALESCE(excluded.synced_at, settings.synced_at)`,
        account,
        JSON.stringify(settings),
        updatedAt,
        updatedAt,
        syncedAt,
    );
}

/** Sets where a paper's saved body is and which model version and revision it holds. Not synced. */
export function setBody(
    documentId: string,
    bodyPath: string | null,
    modelVersion: number | null,
    revision: string | null,
): void {
    const account = requireAccount();
    database().runSync(
        "UPDATE documents SET body_path = ?, model_version = ?, saved_revision = ? WHERE id = ? AND account_id = ?",
        bodyPath,
        modelVersion,
        revision,
        documentId,
        account,
    );
}

/** The body revision saved on the phone and the one the library says is current. */
export function bodyRevisions(
    documentId: string,
): { saved: string | null; current: string } | null {
    const account = requireAccount();
    const row = database().getFirstSync<{ saved_revision: string | null; body_revision: string }>(
        "SELECT saved_revision, body_revision FROM documents WHERE id = ? AND account_id = ?",
        documentId,
        account,
    );
    return row === null ? null : { saved: row.saved_revision, current: row.body_revision };
}

// Sync.

const UPDATED = (table: string, key: string) =>
    `SELECT ${key} AS id, updated_at FROM ${table} WHERE ${key} = ? AND account_id = ?`;

/** Applies pulled records, keeping any local row that's newer. */
export function applyRecords(account: string, records: readonly SyncRecord[]): void {
    if (records.length === 0) return;
    const db = database();
    db.withTransactionSync(() => {
        for (const record of records) applyRecord(db, account, record);
    });
    if (account === accountId) notify(false);
}

function storedUpdatedAt(
    db: SQLiteDatabase,
    table: string,
    key: string,
    id: string,
    account: string,
): number | null {
    return (
        db.getFirstSync<{ updated_at: number }>(UPDATED(table, key), id, account)?.updated_at ??
        null
    );
}

function applyRecord(db: SQLiteDatabase, account: string, record: SyncRecord): void {
    const at = record.updatedAt;
    switch (record.kind) {
        case "item": {
            if (!acceptsIncoming(storedUpdatedAt(db, "documents", "id", record.id, account), at))
                return;
            const item = record.data;
            db.runSync(
                `INSERT INTO documents (id, account_id, title, byline, source_kind, arxiv_id, folder_id, cover_uri,
                    page_count, spoken_words, favourite, added_at, categories_json, body_revision, created_at,
                    updated_at, deleted_at, synced_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (id) DO UPDATE SET title = excluded.title, byline = excluded.byline,
                    source_kind = excluded.source_kind, arxiv_id = excluded.arxiv_id, folder_id = excluded.folder_id,
                    cover_uri = excluded.cover_uri, page_count = excluded.page_count,
                    spoken_words = excluded.spoken_words, favourite = excluded.favourite, added_at = excluded.added_at,
                    categories_json = excluded.categories_json, body_revision = excluded.body_revision,
                    updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, synced_at = excluded.synced_at`,
                record.id,
                account,
                item.title,
                item.byline,
                item.sourceKind,
                item.arxivId,
                item.folderId,
                item.coverUri,
                item.pageCount,
                item.spokenWords,
                item.favourite ? 1 : 0,
                item.addedAt,
                JSON.stringify(item.categories),
                item.bodyRevision,
                at,
                at,
                record.deletedAt,
                at,
            );
            return;
        }
        case "folder": {
            if (!acceptsIncoming(storedUpdatedAt(db, "folders", "id", record.id, account), at))
                return;
            db.runSync(
                `INSERT INTO folders (id, account_id, name, position, created_at, updated_at, deleted_at, synced_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (id) DO UPDATE SET name = excluded.name, position = excluded.position,
                    updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, synced_at = excluded.synced_at`,
                record.id,
                account,
                record.data.name,
                record.data.position,
                at,
                at,
                record.deletedAt,
                at,
            );
            return;
        }
        case "progress": {
            if (
                !acceptsIncoming(
                    storedUpdatedAt(db, "progress", "document_id", record.id, account),
                    at,
                )
            )
                return;
            writeProgress(db, account, record.data, at, at);
            if (record.deletedAt !== null) {
                db.runSync(
                    "UPDATE progress SET deleted_at = ? WHERE document_id = ?",
                    record.deletedAt,
                    record.id,
                );
            }
            return;
        }
        case "note": {
            if (!acceptsIncoming(storedUpdatedAt(db, "notes", "id", record.id, account), at))
                return;
            const note = record.data;
            db.runSync(
                `INSERT INTO notes (id, account_id, document_id, sentence_ids_json, quote, body, created_at, updated_at,
                    deleted_at, synced_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (id) DO UPDATE SET sentence_ids_json = excluded.sentence_ids_json, quote = excluded.quote,
                    body = excluded.body, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
                    synced_at = excluded.synced_at`,
                record.id,
                account,
                note.documentId,
                JSON.stringify(note.sentenceIds),
                note.quote,
                note.body,
                at,
                at,
                record.deletedAt,
                at,
            );
            return;
        }
        case "settings": {
            if (
                !acceptsIncoming(
                    storedUpdatedAt(db, "settings", "account_id", account, account),
                    at,
                )
            )
                return;
            writeSettingsRow(db, account, withDefaults(record.data), at, at);
            return;
        }
    }
}

/**
 * After a full pull, removes local rows the service no longer has, unless they hold edits that
 * haven't been pushed. `seen` holds the pulled records' `recordKey`s.
 */
export function removeUnseen(account: string, seen: ReadonlySet<string>): void {
    const db = database();
    const clean = "account_id = ? AND synced_at IS NOT NULL AND updated_at <= synced_at";
    const tables = [
        { kind: "item", table: "documents", key: "id" },
        { kind: "folder", table: "folders", key: "id" },
        { kind: "progress", table: "progress", key: "document_id" },
        { kind: "note", table: "notes", key: "id" },
    ] as const;
    db.withTransactionSync(() => {
        for (const { kind, table, key } of tables) {
            const rows = db.getAllSync<{ id: string }>(
                `SELECT ${key} AS id FROM ${table} WHERE ${clean}`,
                account,
            );
            for (const row of rows) {
                if (seen.has(recordKey({ kind, id: row.id }))) continue;
                db.runSync(
                    `DELETE FROM ${table} WHERE ${key} = ? AND account_id = ?`,
                    row.id,
                    account,
                );
            }
        }
    });
    if (account === accountId) notify(false);
}

/** Local rows changed since the service last confirmed them, as records to push. */
export function pendingRecords(account: string): SyncRecord[] {
    const db = database();
    const dirty = "account_id = ? AND (synced_at IS NULL OR updated_at > synced_at)";
    const records: SyncRecord[] = [];
    for (const row of db.getAllSync<DocumentRow>(
        `SELECT * FROM documents WHERE ${dirty}`,
        account,
    )) {
        records.push({
            kind: "item",
            id: row.id,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            data: toItem(row),
        });
    }
    for (const row of db.getAllSync<FolderRow>(`SELECT * FROM folders WHERE ${dirty}`, account)) {
        records.push({
            kind: "folder",
            id: row.id,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            data: toFolder(row),
        });
    }
    for (const row of db.getAllSync<ProgressRow>(
        `SELECT * FROM progress WHERE ${dirty}`,
        account,
    )) {
        records.push({
            kind: "progress",
            id: row.document_id,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            data: toProgress(row),
        });
    }
    for (const row of db.getAllSync<NoteRow>(`SELECT * FROM notes WHERE ${dirty}`, account)) {
        const { id, documentId, sentenceIds, quote, body } = toNote(row);
        const note: Note = { id, documentId, sentenceIds, quote, body };
        records.push({
            kind: "note",
            id: row.id,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            data: note,
        });
    }
    const settings = db.getFirstSync<SettingsRow>(`SELECT * FROM settings WHERE ${dirty}`, account);
    if (settings !== null) {
        records.push({
            kind: "settings",
            id: "settings",
            updatedAt: settings.updated_at,
            deletedAt: settings.deleted_at,
            data: withDefaults(JSON.parse(settings.value_json) as ReadingSettings),
        });
    }
    return records;
}

const SYNCED: Record<SyncRecord["kind"], string> = {
    item: "UPDATE documents SET synced_at = ? WHERE id = ? AND account_id = ? AND updated_at = ?",
    folder: "UPDATE folders SET synced_at = ? WHERE id = ? AND account_id = ? AND updated_at = ?",
    progress:
        "UPDATE progress SET synced_at = ? WHERE document_id = ? AND account_id = ? AND updated_at = ?",
    note: "UPDATE notes SET synced_at = ? WHERE id = ? AND account_id = ? AND updated_at = ?",
    settings: "UPDATE settings SET synced_at = ? WHERE account_id = ? AND updated_at = ?",
};

/** Marks pushed records as confirmed, unless the row changed again since. */
export function markPushed(account: string, records: readonly SyncRecord[]): void {
    const db = database();
    db.withTransactionSync(() => {
        for (const record of records) {
            if (record.kind === "settings") {
                db.runSync(SYNCED.settings, record.updatedAt, account, record.updatedAt);
            } else {
                db.runSync(
                    SYNCED[record.kind],
                    record.updatedAt,
                    record.id,
                    account,
                    record.updatedAt,
                );
            }
        }
    });
}

export function syncCursor(account: string): string | null {
    return (
        database().getFirstSync<{ cursor: string | null }>(
            "SELECT cursor FROM sync_state WHERE account_id = ?",
            account,
        )?.cursor ?? null
    );
}

export function saveSyncState(
    account: string,
    patch: { cursor?: string; pulledAt?: number; pushedAt?: number },
): void {
    const now = Date.now();
    database().runSync(
        `INSERT INTO sync_state (account_id, cursor, last_pull_at, last_push_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (account_id) DO UPDATE SET cursor = COALESCE(excluded.cursor, sync_state.cursor),
            last_pull_at = COALESCE(excluded.last_pull_at, sync_state.last_pull_at),
            last_push_at = COALESCE(excluded.last_push_at, sync_state.last_push_at),
            updated_at = excluded.updated_at`,
        account,
        patch.cursor ?? null,
        patch.pulledAt ?? null,
        patch.pushedAt ?? null,
        now,
        now,
    );
}

// Ingest jobs, mirrored for the Processing screen and the "added" notification.

type JobRow = {
    id: string;
    input_json: string;
    state: IngestJob["state"];
    steps_json: string;
    progress: number;
    document_id: string | null;
    findings_json: string | null;
    error_code: string | null;
    error_message: string | null;
    created_at: number;
    updated_at: number;
};

export function rememberJob(job: IngestJob): void {
    const account = accountId;
    if (account === null) return;
    database().runSync(
        `INSERT INTO ingest_jobs (id, account_id, input_json, state, steps_json, progress, document_id, findings_json,
            error_code, error_message, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET state = excluded.state, steps_json = excluded.steps_json,
            progress = excluded.progress, document_id = excluded.document_id, findings_json = excluded.findings_json,
            error_code = excluded.error_code, error_message = excluded.error_message, updated_at = excluded.updated_at`,
        job.id,
        account,
        JSON.stringify(job.input),
        job.state,
        JSON.stringify(job.steps),
        job.progress,
        job.documentId,
        job.findings === null ? null : JSON.stringify(job.findings),
        job.error?.code ?? null,
        job.error?.message ?? null,
        job.createdAt,
        job.updatedAt,
    );
    notify(false);
}

function toLocalJob(row: JobRow): IngestJob {
    return {
        id: row.id,
        input: JSON.parse(row.input_json),
        state: row.state,
        steps: JSON.parse(row.steps_json),
        progress: row.progress,
        documentId: row.document_id,
        findings: row.findings_json === null ? null : JSON.parse(row.findings_json),
        error:
            row.error_code === null
                ? null
                : { code: row.error_code, message: row.error_message ?? "" },
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export function useJob(id: string): IngestJob | null {
    return useLibrary(
        `job:${id}`,
        (db, account) => {
            const row = db.getFirstSync<JobRow>(
                "SELECT * FROM ingest_jobs WHERE id = ? AND account_id = ?",
                id,
                account,
            );
            return row === null ? null : toLocalJob(row);
        },
        null,
    );
}

/** A job as this phone last saw it, or null. */
export function storedJob(id: string): IngestJob | null {
    const account = accountId;
    if (account === null) return null;
    const row = database().getFirstSync<JobRow>(
        "SELECT * FROM ingest_jobs WHERE id = ? AND account_id = ? AND deleted_at IS NULL",
        id,
        account,
    );
    return row === null ? null : toLocalJob(row);
}

/** Jobs this phone last saw queued or running, to check with the service after a restart. */
export function unfinishedJobs(): IngestJob[] {
    const account = accountId;
    if (account === null) return [];
    return database()
        .getAllSync<JobRow>(
            "SELECT * FROM ingest_jobs WHERE account_id = ? AND state IN ('queued', 'running') AND deleted_at IS NULL",
            account,
        )
        .map(toLocalJob);
}

/** The account's jobs, newest first: "Recently added" on the link screen reads these. */
export function useJobs(): IngestJob[] {
    return useLibrary(
        "jobs",
        (db, account) =>
            db
                .getAllSync<JobRow>(
                    "SELECT * FROM ingest_jobs WHERE account_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 50",
                    account,
                )
                .map(toLocalJob),
        [],
    );
}

/** Removes everything stored here for an account: signing out, or deleting the account. */
export function clearAccount(account: string): void {
    const db = database();
    db.withTransactionSync(() => {
        for (const table of [
            "documents",
            "folders",
            "progress",
            "notes",
            "settings",
            "ingest_jobs",
            "sync_state",
            "accounts",
        ]) {
            db.runSync(
                `DELETE FROM ${table} WHERE ${table === "accounts" ? "id" : "account_id"} = ?`,
                account,
            );
        }
    });
    cache.clear();
    notify(false);
}
