import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Account, CodeRequest, Session } from "@readaloud/core/account";
import { forwardingLocalPart } from "@readaloud/core/email-address";
import {
    CODE_TTL_MS,
    isEmail,
    MAX_ATTEMPTS,
    normalizeEmail,
    RESEND_AFTER_MS,
    resendWait,
} from "@readaloud/core/sign-in-code";
import { and, eq, gt, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { accounts as accountTable, db, documents, emailCodes, sessions } from "./db.ts";
import {
    ApiError,
    body,
    clientIp,
    DEFAULT_SECRET,
    isProduction,
    limiter,
    log,
    maskEmail,
    SIGNED_OUT,
} from "./http.ts";
import { mail } from "./mail.ts";
import { keys, removePrefix } from "./storage.ts";

export const SESSION_DAYS = 180;
const NAME_MAX = 80;

const MESSAGES = {
    notEmail: "Enter your email address, for example amara@example.org.",
    wrong: "That code isn't right. Check it and try again.",
    missing: "Ask for a new code and try again.",
    expired: "That code has expired. Ask for a new one.",
    tooMany: "That code has been tried too many times. Ask for a new one.",
    longName: "Names can be up to 80 characters.",
    emailFailed: "The code couldn't be sent. Please try again in a moment.",
};

/**
 * Emails that sign in with a fixed code and get no email: REVIEW_EMAILS (comma separated) with a
 * six-digit REVIEW_CODE. For App Review and for the seeded test accounts in local development.
 */
export function reviewAccounts(env: NodeJS.ProcessEnv = process.env): {
    emails: Set<string>;
    code: string;
} | null {
    const code = env.REVIEW_CODE?.trim() ?? "";
    const emails = (env.REVIEW_EMAILS ?? "")
        .split(",")
        .map((email) => normalizeEmail(email))
        .filter((email) => email !== "");
    if (emails.length === 0 || !/^\d{6}$/.test(code)) return null;
    return { emails: new Set(emails), code };
}

/** The fixed code an email signs in with, or null when it gets an emailed code. */
export function fixedCode(email: string, env: NodeJS.ProcessEnv = process.env): string | null {
    const review = reviewAccounts(env);
    return review !== null && review.emails.has(email) ? review.code : null;
}

const secret = process.env.SESSION_SECRET || DEFAULT_SECRET;

function hashCode(email: string, code: string): string {
    return createHmac("sha256", secret).update(`${email}:${code}`).digest("hex");
}

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export type AccountRow = typeof accountTable.$inferSelect;

export function accountJson(row: AccountRow): Account {
    return { id: row.id, email: row.email, name: row.name, createdAt: row.createdAt.getTime() };
}

/** The account for an email, made on first use with its forwarding address. */
export async function findOrCreateAccount(email: string): Promise<AccountRow> {
    const [found] = await db.select().from(accountTable).where(eq(accountTable.email, email));
    if (found) return found;
    const local = forwardingLocalPart(randomBytes(8).toString("hex"), null);
    const [created] = await db
        .insert(accountTable)
        .values({ email, emailInLocal: local })
        .onConflictDoNothing({ target: accountTable.email })
        .returning();
    if (created) return created;
    const [raced] = await db.select().from(accountTable).where(eq(accountTable.email, email));
    if (!raced) throw new Error(`Account ${maskEmail(email)} vanished`);
    return raced;
}

export async function createSession(accountId: string): Promise<{ token: string; at: number }> {
    const token = randomBytes(32).toString("base64url");
    const [row] = await db
        .insert(sessions)
        .values({ tokenHash: hashToken(token), accountId })
        .returning({ createdAt: sessions.createdAt });
    return { token, at: row?.createdAt.getTime() ?? Date.now() };
}

function bearer(c: Context): string | null {
    return c.req.header("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
}

/**
 * The signed-in account, or a 401 `unauthorized`. Using a session keeps it alive for another
 * SESSION_DAYS.
 */
export async function requireAccount(c: Context): Promise<AccountRow> {
    const token = bearer(c);
    if (!token) throw new ApiError(401, "unauthorized", SIGNED_OUT);
    const [row] = await db
        .update(sessions)
        .set({ expiresAt: sql`now() + make_interval(days => ${SESSION_DAYS})` })
        .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, sql`now()`)))
        .returning({ accountId: sessions.accountId });
    if (!row) throw new ApiError(401, "unauthorized", SIGNED_OUT);
    const [account] = await db
        .select()
        .from(accountTable)
        .where(eq(accountTable.id, row.accountId));
    if (!account) throw new ApiError(401, "unauthorized", SIGNED_OUT);
    return account;
}

/** Deletes the account; every row cascades from it, and its documents' files go after. */
export async function deleteAccount(accountId: string): Promise<void> {
    const owned = await db
        .select({ id: documents.id })
        .from(documents)
        .where(eq(documents.accountId, accountId));
    await db.delete(accountTable).where(eq(accountTable.id, accountId));
    for (const document of owned) await removePrefix(keys.document(document.id));
}

const Email = z.string().max(320);
const startsPerIp = limiter("code-ip", 20, 15 * 60_000);
const startsPerEmailDay = limiter("code-email-day", 10, 86_400_000);
const verifiesPerIp = limiter("verify-ip", 50, 15 * 60_000);

/**
 * The per-address limits. Outside production a request from this machine is exempt, so the
 * simulator and the Maestro flows can sign in as often as they need.
 */
export function perAddress(
    c: Context,
    limit: { take(id: string): void },
    production = isProduction,
): void {
    const ip = clientIp(c);
    if (!production && LOOPBACK.has(ip)) return;
    limit.take(ip);
}

const LOOPBACK = new Set(["local", "127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export const accountRoutes = new Hono();

accountRoutes.post("/v1/auth/code", async (c) => {
    const email = normalizeEmail((await body(c, z.object({ email: Email }))).email);
    if (!isEmail(email)) throw new ApiError(400, "invalid", MESSAGES.notEmail);
    perAddress(c, startsPerIp);
    const now = Date.now();
    // Listed emails sign in with their fixed code; they may sign in often, so no limits apply.
    const fixed = fixedCode(email);
    if (fixed === null) {
        const [previous] = await db
            .select({ sentAt: emailCodes.sentAt })
            .from(emailCodes)
            .where(eq(emailCodes.email, email));
        const wait = resendWait(previous?.sentAt.getTime() ?? null, now);
        if (wait > 0) {
            throw new ApiError(
                429,
                "rate_limited",
                `A code was just sent. You can ask for another in ${wait} seconds.`,
                wait,
            );
        }
        startsPerEmailDay.take(email);
    }
    const code = fixed ?? String(randomInt(0, 1_000_000)).padStart(6, "0");
    const values = {
        codeHash: hashCode(email, code),
        attempts: 0,
        sentAt: new Date(now),
        expiresAt: new Date(now + CODE_TTL_MS),
    };
    await db
        .insert(emailCodes)
        .values({ email, ...values })
        .onConflictDoUpdate({ target: emailCodes.email, set: values });
    if (fixed === null) {
        try {
            await mail.send({
                to: email,
                subject: `${code} is your readaloud code`,
                text: `Your readaloud sign-in code is ${code}.\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.\n`,
            });
        } catch (error) {
            log("error", "sign-in email failed", { email: maskEmail(email), error: String(error) });
            throw new ApiError(500, "unknown", MESSAGES.emailFailed);
        }
    }
    const result: CodeRequest = {
        email,
        expiresAt: now + CODE_TTL_MS,
        resendAt: now + RESEND_AFTER_MS,
    };
    return c.json(result);
});

accountRoutes.post("/v1/auth/verify", async (c) => {
    const input = await body(c, z.object({ email: Email, code: z.string().max(40) }));
    const email = normalizeEmail(input.email);
    const code = input.code.replace(/\D/g, "");
    perAddress(c, verifiesPerIp);
    const [stored] = await db.select().from(emailCodes).where(eq(emailCodes.email, email));
    if (!stored) throw new ApiError(400, "invalid", MESSAGES.missing);
    if (stored.attempts >= MAX_ATTEMPTS) throw new ApiError(400, "invalid", MESSAGES.tooMany);
    if (stored.expiresAt.getTime() <= Date.now()) {
        throw new ApiError(410, "expired", MESSAGES.expired);
    }
    // The attempt is counted before the code is compared, in one statement, so parallel guesses
    // can't get past the limit.
    const [counted] = await db
        .update(emailCodes)
        .set({ attempts: sql`${emailCodes.attempts} + 1` })
        .where(and(eq(emailCodes.email, email), sql`${emailCodes.attempts} < ${MAX_ATTEMPTS}`))
        .returning({ codeHash: emailCodes.codeHash });
    if (!counted) throw new ApiError(400, "invalid", MESSAGES.tooMany);
    const expected = Buffer.from(counted.codeHash, "hex");
    const given = Buffer.from(hashCode(email, code), "hex");
    if (code.length !== 6 || !timingSafeEqual(expected, given)) {
        throw new ApiError(400, "invalid", MESSAGES.wrong);
    }
    await db.delete(emailCodes).where(eq(emailCodes.email, email));
    const account = await findOrCreateAccount(email);
    const session = await createSession(account.id);
    const result: Session = {
        accountId: account.id,
        email: account.email,
        token: session.token,
        createdAt: session.at,
    };
    return c.json(result);
});

accountRoutes.post("/v1/auth/sign-out", async (c) => {
    const token = bearer(c);
    if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    return c.body(null, 204);
});

accountRoutes.get("/v1/account", async (c) => c.json(accountJson(await requireAccount(c))));

accountRoutes.patch("/v1/account", async (c) => {
    const account = await requireAccount(c);
    const { name } = await body(c, z.object({ name: z.string().nullable() }));
    const trimmed = name?.trim() || null;
    if (trimmed !== null && trimmed.length > NAME_MAX) {
        throw new ApiError(400, "invalid", MESSAGES.longName);
    }
    const [updated] = await db
        .update(accountTable)
        .set({ name: trimmed })
        .where(eq(accountTable.id, account.id))
        .returning();
    return c.json(accountJson(updated ?? account));
});

accountRoutes.delete("/v1/account", async (c) => {
    const account = await requireAccount(c);
    await deleteAccount(account.id);
    log("info", "account deleted", { accountId: account.id });
    return c.body(null, 204);
});
