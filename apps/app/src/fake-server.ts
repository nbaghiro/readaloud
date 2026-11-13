import { ServiceError, toServiceError } from "@readaloud/core/service-error";
import { Directory, File, Paths } from "expo-file-system";
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { migrate, openDatabase } from "./database.ts";

/**
 * What the fake services share: their own database, `fake-server.db`, kept apart from the app's
 * so the app only ever sees what a real server would send it; a wait on every call; and the dev
 * tools' "Simulate offline" and "Slow network".
 */

const NAME = "fake-server.db";

const MIGRATIONS: string[] = [
    `
    CREATE TABLE server_accounts (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, demo_key TEXT,
        email_in_local TEXT NOT NULL, plan_json TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE TABLE server_codes (
        email TEXT PRIMARY KEY, code TEXT NOT NULL, expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE TABLE server_sessions (
        token TEXT PRIMARY KEY, account_id TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE TABLE server_records (
        account_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data_json TEXT NOT NULL,
        seq INTEGER NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER,
        PRIMARY KEY (account_id, kind, id)
    );
    CREATE INDEX server_records_by_seq ON server_records (account_id, seq);
    CREATE TABLE server_documents (
        account_id TEXT NOT NULL, id TEXT NOT NULL, source TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER,
        PRIMARY KEY (account_id, id)
    );
    CREATE TABLE server_jobs (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL, input_json TEXT NOT NULL, state TEXT NOT NULL,
        steps_json TEXT NOT NULL, progress REAL NOT NULL, document_id TEXT, findings_json TEXT,
        error_json TEXT,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
    );
    CREATE TABLE server_sequence (account_id TEXT PRIMARY KEY, seq INTEGER NOT NULL);
    `,
];

let opening: Promise<SQLiteDatabase> | null = null;

export function serverDatabase(): Promise<SQLiteDatabase> {
    opening ??= (async () => {
        const db = await openDatabaseAsync(NAME);
        await migrate(db, MIGRATIONS);
        return db;
    })().catch((error: unknown) => {
        opening = null;
        throw error;
    });
    return opening;
}

export async function deleteServerDatabase(): Promise<void> {
    const db = opening ? await opening.catch(() => null) : null;
    opening = null;
    await db?.closeAsync();
    await deleteDatabaseAsync(NAME);
    const files = new Directory(Paths.document, "fake-server");
    if (files.exists) files.delete();
}

export type NetworkFlags = { offline: boolean; slow: boolean };

let flags: NetworkFlags = { offline: false, slow: false };
const flagListeners = new Set<() => void>();

export function networkFlags(): NetworkFlags {
    return flags;
}

export function setNetworkFlags(patch: Partial<NetworkFlags>): void {
    flags = { ...flags, ...patch };
    for (const listener of flagListeners) listener();
}

export function subscribeNetworkFlags(listener: () => void): () => void {
    flagListeners.add(listener);
    return () => flagListeners.delete(listener);
}

export const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
export const DISK_FULL_MESSAGE = "Your iPhone is out of storage. Free up some space and try again.";

/** A random wait like a round trip: 150 to 600 ms, or 1.5 to 3 s with "Slow network" on. */
export function latency(): Promise<void> {
    const [low, high] = flags.slow ? [1500, 3000] : [150, 600];
    const ms = low + Math.random() * (high - low);
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Rejects with `network` while "Simulate offline" is on. */
export function offline(): void {
    if (flags.offline) throw new ServiceError("network", OFFLINE_MESSAGE);
}

/** Maps storage failures to a message the person can act on; keeps service errors as they are. */
export function toFakeError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error;
    const message = error instanceof Error ? error.message : String(error);
    if (/disk is full|SQLITE_FULL|no space|ENOSPC|out of space/i.test(message)) {
        return new ServiceError("unknown", DISK_FULL_MESSAGE);
    }
    return toServiceError(error);
}

/** One call to the fake server: offline check, a wait, then the work, with errors mapped. */
export async function call<T>(work: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
    try {
        offline();
        await latency();
        offline();
        return await work(await serverDatabase());
    } catch (error) {
        throw toFakeError(error);
    }
}

export type Caller = { accountId: string; email: string; name: string | null };

const SIGNED_OUT = "You've been signed out. Sign in again to continue.";

/**
 * The account behind the session token the app keeps, as an HTTP call would send it. Rejects
 * with `unauthorized` when there's no session or it has ended.
 */
export async function authorize(db: SQLiteDatabase): Promise<Caller> {
    const app = await openDatabase();
    const row = await app.getFirstAsync<{ token: string }>(
        "SELECT token FROM accounts WHERE token IS NOT NULL AND deleted_at IS NULL LIMIT 1",
    );
    if (row === null) throw new ServiceError("unauthorized", SIGNED_OUT);
    const caller = await db.getFirstAsync<{ id: string; email: string; name: string | null }>(
        `SELECT a.id, a.email, a.name FROM server_sessions s
         JOIN server_accounts a ON a.id = s.account_id
         WHERE s.token = ? AND s.deleted_at IS NULL AND a.deleted_at IS NULL`,
        row.token,
    );
    if (caller === null) throw new ServiceError("unauthorized", SIGNED_OUT);
    return { accountId: caller.id, email: caller.email, name: caller.name };
}

/** The account's next record sequence number; the sync cursor counts these. */
export async function nextSeq(db: SQLiteDatabase, accountId: string): Promise<number> {
    await db.runAsync(
        `INSERT INTO server_sequence (account_id, seq) VALUES (?, 1)
         ON CONFLICT (account_id) DO UPDATE SET seq = seq + 1`,
        accountId,
    );
    const row = await db.getFirstAsync<{ seq: number }>(
        "SELECT seq FROM server_sequence WHERE account_id = ?",
        accountId,
    );
    return row?.seq ?? 1;
}

/** Where the fake keeps a document it parsed: `fake-server/<accountId>/<documentId>.json`. */
export function serverDocumentFile(accountId: string, documentId: string): File {
    return new File(Paths.document, "fake-server", accountId, `${documentId}.json`);
}
