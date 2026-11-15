import type { Account, AccountService, CodeRequest, Session } from "@readaloud/core/account";
import { normalizeEmail } from "@readaloud/core/sign-in-code";
import { request } from "./api.ts";
import { openDatabase } from "./database.ts";

/**
 * Email and a six digit code, through the API. The session token is kept in the app's `accounts`
 * table and sent with every call.
 */

/** Keeps the session and the account's details on the phone. */
async function keep(account: Pick<Account, "id" | "email" | "name">, token: string | null) {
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
            now,
            now,
        );
    });
}

async function rememberName(account: Account): Promise<Account> {
    const app = await openDatabase();
    await app.runAsync(
        "UPDATE accounts SET name = ?, updated_at = ? WHERE id = ?",
        account.name,
        Date.now(),
        account.id,
    );
    return account;
}

export const httpAccount: AccountService = {
    requestCode: (email) =>
        request<CodeRequest>("POST", "/v1/auth/code", {
            auth: false,
            json: { email: normalizeEmail(email) },
        }),

    verifyCode: async (email, code) => {
        const session = await request<Session>("POST", "/v1/auth/verify", {
            auth: false,
            json: { email: normalizeEmail(email), code },
        });
        await keep({ id: session.accountId, email: session.email, name: null }, session.token);
        return session;
    },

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

    getAccount: async () => rememberName(await request<Account>("GET", "/v1/account")),

    updateAccount: async (patch) =>
        rememberName(
            patch.name === undefined
                ? await request<Account>("GET", "/v1/account")
                : await request<Account>("PATCH", "/v1/account", { json: { name: patch.name } }),
        ),

    signOut: async () => {
        const app = await openDatabase();
        const row = await app.getFirstAsync<{ token: string }>(
            "SELECT token FROM accounts WHERE token IS NOT NULL LIMIT 1",
        );
        // Ending the session on the server is best effort: signing out works offline.
        if (row !== null) {
            await request<void>("POST", "/v1/auth/sign-out").catch(() => undefined);
        }
        await app.runAsync("UPDATE accounts SET token = NULL WHERE token IS NOT NULL");
    },

    deleteAccount: async () => {
        const session = await httpAccount.currentSession();
        await request<void>("DELETE", "/v1/account");
        const app = await openDatabase();
        await app.runAsync(
            "UPDATE accounts SET token = NULL, deleted_at = ? WHERE id = ?",
            Date.now(),
            session?.accountId ?? "",
        );
    },
};
