import type { Account, AccountService, CodeRequest, Session } from "@readaloud/core/account";
import { forwardingLocalPart } from "@readaloud/core/email-address";
import { ServiceError } from "@readaloud/core/service-error";
import {
    checkCode,
    cleanCode,
    CODE_TTL_MS,
    isEmail,
    normalizeEmail,
    RESEND_AFTER_MS,
    resendWait,
} from "@readaloud/core/sign-in-code";
import type { SQLiteDatabase } from "expo-sqlite";
import { openDatabase } from "./database.ts";
import { demoAccountFor } from "./demo-fixtures.ts";
import { seedAccount } from "./fake-library-sync.ts";
import { authorize, call } from "./fake-server.ts";
import { newCode, newId, newToken } from "./ids.ts";
import { planFor } from "./purchases-stub.ts";

/**
 * Email and a six digit code, as LingerCam signs in. No email is sent: in development builds
 * every code is 000000, and a release build can't sign in until the real service exists.
 */

export const DEV_CODE = "000000";

type AccountRow = { id: string; email: string; name: string | null; created_at: number };

function toAccount(row: AccountRow): Account {
    return { id: row.id, email: row.email, name: row.name, createdAt: row.created_at };
}

async function findAccount(db: SQLiteDatabase, email: string): Promise<AccountRow | null> {
    return db.getFirstAsync<AccountRow>(
        "SELECT id, email, name, created_at FROM server_accounts WHERE email = ? AND deleted_at IS NULL",
        email,
    );
}

async function createAccount(db: SQLiteDatabase, email: string): Promise<AccountRow> {
    const demo = demoAccountFor(email);
    const id = newId();
    const now = Date.now();
    const name = demo?.name ?? null;
    // A deleted account's email can sign up again as a new account.
    await db.runAsync(
        "DELETE FROM server_accounts WHERE email = ? AND deleted_at IS NOT NULL",
        email,
    );
    await db.runAsync(
        `INSERT INTO server_accounts (id, email, name, demo_key, email_in_local, plan_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        email,
        name,
        demo?.key ?? null,
        forwardingLocalPart(id, name),
        JSON.stringify(planFor(demo?.plan ?? "free", demo?.planDays ?? 0, now)),
        now,
        now,
    );
    await seedAccount(db, id, demo);
    return { id, email, name, created_at: now };
}

/** Keeps the session in the app's database, the way an HTTP client keeps its token. */
async function keepSession(account: AccountRow, token: string | null): Promise<void> {
    const app = await openDatabase();
    const now = Date.now();
    await app.withTransactionAsync(async () => {
        await app.runAsync("UPDATE accounts SET token = NULL WHERE token IS NOT NULL");
        await app.runAsync(
            `INSERT INTO accounts (id, email, name, token, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (id) DO UPDATE SET email = excluded.email, name = excluded.name,
                token = excluded.token, updated_at = excluded.updated_at, deleted_at = NULL`,
            account.id,
            account.email,
            account.name,
            token,
            account.created_at,
            now,
        );
    });
}

const NOT_EMAIL = "Enter your email address, for example amara@example.org.";
const WRONG_CODE = "That code isn't right. Check it and try again.";
const NO_CODE = "Ask for a new code and try again.";
const OLD_CODE = "That code has expired. Ask for a new one.";
const TOO_MANY = "That code has been tried too many times. Ask for a new one.";
const NOT_YET = "Signing in isn't available in this version yet.";

export const fakeAccount: AccountService = {
    requestCode: (raw) =>
        call(async (db): Promise<CodeRequest> => {
            const email = normalizeEmail(raw);
            if (!isEmail(email)) throw new ServiceError("invalid", NOT_EMAIL);
            if (!__DEV__) throw new ServiceError("needs_server", NOT_YET);
            const now = Date.now();
            const previous = await db.getFirstAsync<{ sent_at: number }>(
                "SELECT sent_at FROM server_codes WHERE email = ?",
                email,
            );
            const waitSeconds = resendWait(previous?.sent_at ?? null, now);
            if (waitSeconds > 0) {
                throw new ServiceError(
                    "rate_limited",
                    `A code was just sent. You can ask for another in ${waitSeconds} seconds.`,
                    { retryAfter: waitSeconds },
                );
            }
            if ((await findAccount(db, email)) === null) await createAccount(db, email);
            const code = __DEV__ ? DEV_CODE : newCode();
            await db.runAsync(
                `INSERT OR REPLACE INTO server_codes (email, code, expires_at, attempts, sent_at, created_at, updated_at)
                 VALUES (?, ?, ?, 0, ?, ?, ?)`,
                email,
                code,
                now + CODE_TTL_MS,
                now,
                now,
                now,
            );
            return { email, expiresAt: now + CODE_TTL_MS, resendAt: now + RESEND_AFTER_MS };
        }),

    verifyCode: (raw, code) =>
        call(async (db): Promise<Session> => {
            const email = normalizeEmail(raw);
            const stored = await db.getFirstAsync<{
                code: string;
                expires_at: number;
                attempts: number;
            }>("SELECT code, expires_at, attempts FROM server_codes WHERE email = ?", email);
            // Demo accounts take 000000 at any time in development, so the picker needs no request.
            const demoShortcut =
                __DEV__ && demoAccountFor(email) !== null && cleanCode(code) === DEV_CODE;
            const check = demoShortcut
                ? "ok"
                : checkCode(
                      stored && {
                          code: stored.code,
                          expiresAt: stored.expires_at,
                          attempts: stored.attempts,
                      },
                      code,
                      Date.now(),
                  );
            if (check === "wrong") {
                await db.runAsync(
                    "UPDATE server_codes SET attempts = attempts + 1 WHERE email = ?",
                    email,
                );
                throw new ServiceError("invalid", WRONG_CODE);
            }
            if (check === "missing") throw new ServiceError("invalid", NO_CODE);
            if (check === "too_many") throw new ServiceError("invalid", TOO_MANY);
            if (check === "expired") throw new ServiceError("expired", OLD_CODE);
            const account = (await findAccount(db, email)) ?? (await createAccount(db, email));
            await db.runAsync("DELETE FROM server_codes WHERE email = ?", email);
            const token = newToken();
            const now = Date.now();
            await db.runAsync(
                "INSERT INTO server_sessions (token, account_id, created_at, updated_at) VALUES (?, ?, ?, ?)",
                token,
                account.id,
                now,
                now,
            );
            await keepSession(account, token);
            return { accountId: account.id, email: account.email, token, createdAt: now };
        }),

    currentSession: async () => {
        const app = await openDatabase();
        const row = await app.getFirstAsync<{
            id: string;
            email: string;
            token: string;
            updated_at: number;
        }>(
            "SELECT id, email, token, updated_at FROM accounts WHERE token IS NOT NULL AND deleted_at IS NULL LIMIT 1",
        );
        return (
            row && {
                accountId: row.id,
                email: row.email,
                token: row.token,
                createdAt: row.updated_at,
            }
        );
    },

    getAccount: () =>
        call(async (db) => {
            const { accountId } = await authorize(db);
            const row = await db.getFirstAsync<AccountRow>(
                "SELECT id, email, name, created_at FROM server_accounts WHERE id = ?",
                accountId,
            );
            if (row === null) throw new ServiceError("unauthorized", "You've been signed out.");
            return toAccount(row);
        }),

    updateAccount: (patch) =>
        call(async (db) => {
            const { accountId } = await authorize(db);
            const name =
                patch.name === undefined ? undefined : (patch.name?.trim() ?? null) || null;
            if (name !== undefined && name !== null && name.length > 80) {
                throw new ServiceError("invalid", "Names can be up to 80 characters.");
            }
            if (name !== undefined) {
                await db.runAsync(
                    "UPDATE server_accounts SET name = ?, updated_at = ? WHERE id = ?",
                    name,
                    Date.now(),
                    accountId,
                );
            }
            const row = await db.getFirstAsync<AccountRow>(
                "SELECT id, email, name, created_at FROM server_accounts WHERE id = ?",
                accountId,
            );
            if (row === null) throw new ServiceError("unauthorized", "You've been signed out.");
            const app = await openDatabase();
            await app.runAsync(
                "UPDATE accounts SET name = ?, updated_at = ? WHERE id = ?",
                row.name,
                Date.now(),
                row.id,
            );
            return toAccount(row);
        }),

    signOut: async () => {
        const app = await openDatabase();
        const row = await app.getFirstAsync<{ token: string }>(
            "SELECT token FROM accounts WHERE token IS NOT NULL LIMIT 1",
        );
        await app.runAsync("UPDATE accounts SET token = NULL WHERE token IS NOT NULL");
        if (row === null) return;
        // Ending the session on the server is best effort: signing out works offline.
        await call(async (db) => {
            await db.runAsync(
                "UPDATE server_sessions SET deleted_at = ? WHERE token = ?",
                Date.now(),
                row.token,
            );
        }).catch(() => undefined);
    },

    deleteAccount: () =>
        call(async (db) => {
            const { accountId } = await authorize(db);
            const now = Date.now();
            await db.withTransactionAsync(async () => {
                await db.runAsync(
                    "UPDATE server_accounts SET deleted_at = ? WHERE id = ?",
                    now,
                    accountId,
                );
                await db.runAsync(
                    "UPDATE server_sessions SET deleted_at = ? WHERE account_id = ?",
                    now,
                    accountId,
                );
                await db.runAsync("DELETE FROM server_records WHERE account_id = ?", accountId);
                await db.runAsync("DELETE FROM server_documents WHERE account_id = ?", accountId);
                await db.runAsync("DELETE FROM server_jobs WHERE account_id = ?", accountId);
                await db.runAsync("DELETE FROM server_sequence WHERE account_id = ?", accountId);
            });
            const app = await openDatabase();
            await app.runAsync(
                "UPDATE accounts SET token = NULL, deleted_at = ? WHERE id = ?",
                now,
                accountId,
            );
        }),
};
