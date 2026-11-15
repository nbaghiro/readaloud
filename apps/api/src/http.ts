import { getConnInfo } from "@hono/node-server/conninfo";
import type { ServiceErrorCode } from "@readaloud/core/service-error";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";

/**
 * An error the app can act on, rendered as `{ code, message, retryAfter }`. The codes are the
 * app's `ServiceErrorCode`s, so the HTTP client maps the body straight into a `ServiceError`, and
 * the messages are written for the person using the app.
 */
export class ApiError extends Error {
    readonly status: ContentfulStatusCode;
    readonly code: ServiceErrorCode;
    readonly retryAfter: number | null;

    constructor(
        status: ContentfulStatusCode,
        code: ServiceErrorCode,
        message: string,
        retryAfter: number | null = null,
    ) {
        super(message);
        this.status = status;
        this.code = code;
        this.retryAfter = retryAfter;
    }
}

export const SIGNED_OUT = "You've been signed out. Sign in again to continue.";
const UNREADABLE = "Something went wrong. Please try again.";

/** The parsed JSON body, or a 400 `invalid` when it isn't JSON or doesn't match `schema`. */
export async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
    let raw: unknown;
    try {
        raw = await c.req.json();
    } catch {
        throw new ApiError(400, "invalid", UNREADABLE);
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
        log("info", "invalid request", { path: c.req.path, issue: parsed.error.issues[0] });
        throw new ApiError(400, "invalid", UNREADABLE);
    }
    return parsed.data;
}

type Level = "info" | "warn" | "error";

/** One JSON line per entry, to stdout or stderr. */
export function log(level: Level, message: string, extra: Record<string, unknown> = {}): void {
    if (process.env.LOG_SILENT === "1" && level !== "error") return;
    const line = JSON.stringify({ level, message, time: new Date().toISOString(), ...extra });
    (level === "info" ? process.stdout : process.stderr).write(`${line}\n`);
}

export function errorDetail(error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    const code = "code" in error && typeof error.code === "string" ? error.code : null;
    const cause = error.cause instanceof Error ? error.cause.message : null;
    return [error.name, code, error.message, cause].filter((part) => part).join(": ");
}

/** "a***@example.org", for logs. */
export function maskEmail(email: string): string {
    const [local = "", domain = ""] = email.split("@");
    return `${local.slice(0, 1)}***@${domain}`;
}

export const isProduction = process.env.NODE_ENV === "production";

/** The store stand-in's purchase route. Off unless DEV_ROUTES=1, and never in production. */
export const devRoutes = process.env.DEV_ROUTES === "1" && !isProduction;

export const DEFAULT_SECRET = "local-development-only";

/** Settings production can't run without; each would otherwise fall back to a local default. */
export function productionProblems(env: NodeJS.ProcessEnv = process.env): string[] {
    const problems: string[] = [];
    if (!env.SESSION_SECRET || env.SESSION_SECRET === DEFAULT_SECRET) {
        problems.push("SESSION_SECRET");
    }
    for (const key of [
        "DATABASE_URL",
        "PUBLIC_API_URL",
        "S3_ENDPOINT",
        "S3_ACCESS_KEY_ID",
        "S3_SECRET_ACCESS_KEY",
        "SMTP_URL",
    ]) {
        if (!env[key]) problems.push(key);
    }
    if (env.S3_SECRET_ACCESS_KEY === "readaloud-local") problems.push("S3_SECRET_ACCESS_KEY");
    if (env.DEV_ROUTES === "1") problems.push("DEV_ROUTES");
    // Listed emails without a valid code would get real emails instead of signing in.
    if (env.REVIEW_EMAILS && !/^\d{6}$/.test(env.REVIEW_CODE?.trim() ?? "")) {
        problems.push("REVIEW_CODE");
    }
    return problems;
}

/**
 * The caller's address. Behind a proxy (TRUST_PROXY=1) that is the last entry the proxy appended
 * to X-Forwarded-For; otherwise the socket's address.
 */
export function clientIp(c: Context): string {
    if (process.env.TRUST_PROXY === "1") {
        const forwarded = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();
        if (forwarded) return forwarded;
    }
    try {
        return getConnInfo(c).remote.address ?? "local";
    } catch {
        return "local";
    }
}

const hits = new Map<string, number[]>();

function recent(key: string, windowMs: number, now: number): number[] {
    const kept = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.size > 50_000) {
        for (const [k, times] of hits) if (now - (times.at(-1) ?? 0) > 86_400_000) hits.delete(k);
    }
    hits.set(key, kept);
    return kept;
}

const TOO_MANY = "That's a lot of tries. Wait a few minutes and try again.";

/**
 * A sliding-window counter in memory, enough for one API instance. `take` refuses with 429 once
 * `max` hits are in the window, and records one otherwise.
 */
export function limiter(name: string, max: number, windowMs: number) {
    return {
        take(id: string): void {
            const now = Date.now();
            const times = recent(`${name}:${id}`, windowMs, now);
            if (times.length >= max) {
                const retryAfter = Math.ceil(((times[0] ?? now) + windowMs - now) / 1000);
                throw new ApiError(429, "rate_limited", TOO_MANY, retryAfter);
            }
            times.push(now);
        },
    };
}
