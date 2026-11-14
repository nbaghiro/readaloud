import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";

/**
 * The app's own database, `readaloud.db`: the local copy of the library, the session and the
 * narration cache index. Opened and migrated before the first screen. Each migration runs once,
 * recorded in `PRAGMA user_version`; add new ones at the end and never edit a released one.
 */

const NAME = "readaloud.db";

const MIGRATIONS: string[] = [
    `
    CREATE TABLE accounts (
        id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT, token TEXT,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE TABLE documents (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL,
        title TEXT NOT NULL, byline TEXT NOT NULL, source_kind TEXT NOT NULL, arxiv_id TEXT,
        folder_id TEXT, cover_uri TEXT, page_count INTEGER, spoken_words INTEGER NOT NULL DEFAULT 0,
        favourite INTEGER NOT NULL DEFAULT 0, added_at INTEGER NOT NULL,
        body_path TEXT, model_version INTEGER,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
    );
    CREATE INDEX documents_by_account ON documents (account_id, deleted_at, added_at);
    CREATE TABLE folders (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
    );
    CREATE TABLE progress (
        document_id TEXT PRIMARY KEY, account_id TEXT NOT NULL,
        section_id TEXT, block_id TEXT, sentence_id TEXT, fraction REAL NOT NULL DEFAULT 0,
        listened_ms INTEGER NOT NULL DEFAULT 0, sections_json TEXT NOT NULL DEFAULT '{}',
        last_opened_at INTEGER, finished_at INTEGER,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
    );
    CREATE TABLE notes (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL, document_id TEXT NOT NULL,
        sentence_ids_json TEXT NOT NULL, quote TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
    );
    CREATE INDEX notes_by_document ON notes (document_id, deleted_at, created_at);
    CREATE TABLE settings (
        account_id TEXT PRIMARY KEY, value_json TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
    );
    CREATE TABLE ingest_jobs (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL, input_json TEXT NOT NULL, state TEXT NOT NULL,
        steps_json TEXT NOT NULL, progress REAL NOT NULL DEFAULT 0, document_id TEXT,
        findings_json TEXT, error_code TEXT, error_message TEXT,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE TABLE narration_cache (
        key TEXT PRIMARY KEY, document_id TEXT NOT NULL, section_id TEXT NOT NULL,
        voice_id TEXT NOT NULL, engine_voice_id TEXT NOT NULL, settings_version TEXT NOT NULL,
        directory TEXT NOT NULL, duration_ms INTEGER NOT NULL, bytes INTEGER NOT NULL,
        last_played_at INTEGER,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE INDEX narration_by_document ON narration_cache (document_id);
    CREATE TABLE sync_state (
        account_id TEXT PRIMARY KEY, cursor TEXT, last_pull_at INTEGER, last_push_at INTEGER,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    `,
    `
    ALTER TABLE documents ADD COLUMN categories_json TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE documents ADD COLUMN body_revision TEXT NOT NULL DEFAULT '';
    ALTER TABLE documents ADD COLUMN saved_revision TEXT;
    `,
];

/** Applies the migrations after `user_version`, each in its own transaction. */
export async function migrate(db: SQLiteDatabase, migrations: readonly string[]): Promise<void> {
    await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
    const current = row?.user_version ?? 0;
    for (let version = current; version < migrations.length; version += 1) {
        const sql = migrations[version] ?? "";
        await db.withExclusiveTransactionAsync(async (txn) => {
            await txn.execAsync(sql);
            await txn.execAsync(`PRAGMA user_version = ${version + 1}`);
        });
    }
}

let opening: Promise<SQLiteDatabase> | null = null;
let opened: SQLiteDatabase | null = null;

/** Opens and migrates the database once; later calls share it. */
export function openDatabase(): Promise<SQLiteDatabase> {
    opening ??= (async () => {
        const db = await openDatabaseAsync(NAME);
        await migrate(db, MIGRATIONS);
        opened = db;
        return db;
    })().catch((error: unknown) => {
        opening = null;
        throw error;
    });
    return opening;
}

/** The open database, for synchronous reads in hooks. Throws if called before `openDatabase`. */
export function database(): SQLiteDatabase {
    if (opened === null) throw new Error("The database isn't open yet.");
    return opened;
}

/** Closes and deletes the file: "Reset to fixtures" in the dev tools. */
export async function deleteDatabase(): Promise<void> {
    const db = opened ?? (opening ? await opening.catch(() => null) : null);
    opened = null;
    opening = null;
    await db?.closeAsync();
    await deleteDatabaseAsync(NAME);
}
