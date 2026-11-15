import { randomBytes } from "node:crypto";
import { createSession, findOrCreateAccount } from "./accounts.ts";
import { migrate, sql } from "./db.ts";
import { mail, type Message } from "./mail.ts";
import { createApp } from "./server.ts";
import { removePrefix } from "./storage.ts";

/**
 * Shared by the integration tests, and their global setup: each run starts from an empty test
 * database and an empty test bucket.
 */
export default async function setup(): Promise<() => Promise<void>> {
    await sql.unsafe(`
        drop schema if exists public cascade;
        drop schema if exists drizzle cascade;
        create schema public;
    `);
    await migrate();
    await removePrefix("");
    return async () => {
        await sql.end({ timeout: 5 });
    };
}

export const app = createApp();

/** A parsed JSON reply, loosely typed so tests can reach into any route's shape. */
export type Loose = { readonly [key: string]: Loose } & { readonly [index: number]: Loose };

export interface Reply {
    status: number;
    body: Loose;
    headers: Headers;
}

/** A made-up client address, so tests don't share the per-address limits. */
export function newAddress(): string {
    const [a = 0, b = 0, c = 0] = randomBytes(3);
    return `10.${a}.${b}.${c}`;
}

export async function call(
    method: string,
    path: string,
    options: { token?: string; json?: unknown; headers?: Record<string, string> } = {},
): Promise<Reply> {
    const headers: Record<string, string> = { "x-forwarded-for": newAddress(), ...options.headers };
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    let body: string | undefined;
    if (options.json !== undefined && method !== "GET") {
        headers["content-type"] = "application/json";
        body = JSON.stringify(options.json);
    }
    const res = await app.request(path, { method, headers, ...(body ? { body } : {}) });
    const text = await res.text();
    let parsed: unknown;
    try {
        parsed = text ? JSON.parse(text) : {};
    } catch {
        parsed = { text };
    }
    return { status: res.status, body: parsed as Loose, headers: res.headers };
}

export function newEmail(): string {
    return `reader-${randomBytes(6).toString("hex")}@example.org`;
}

export async function newAccount(): Promise<{ token: string; accountId: string; email: string }> {
    const email = newEmail();
    const account = await findOrCreateAccount(email);
    const { token } = await createSession(account.id);
    return { token, accountId: account.id, email };
}

/** Collects what would be emailed, instead of writing it to the log. */
export function captureMail(): Message[] {
    const sent: Message[] = [];
    mail.send = async (message) => {
        sent.push(message);
    };
    return sent;
}
