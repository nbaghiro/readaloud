import { ServiceError, type ServiceErrorCode } from "@readaloud/core/service-error";
import { openDatabase } from "./database.ts";
import { networkFlags } from "./network-flags.ts";

/**
 * The HTTP client every service uses. The API is found through EXPO_PUBLIC_API_URL; development
 * builds fall back to the local API on 8150. Errors arrive as `{ code, message, retryAfter }` and
 * become `ServiceError`s as they are; a request that never reaches the API becomes `network`.
 */

const LOCAL_API = "http://localhost:8150";

export const API_URL: string | null =
    process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? LOCAL_API : null);

export const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
const NO_SERVER = "Signing in isn't available in this version yet.";
const UNREADABLE = "Something went wrong. Please try again.";
const TIMEOUT_MS = 30_000;

const CODES: ReadonlySet<ServiceErrorCode> = new Set([
    "unauthorized",
    "not_found",
    "invalid",
    "expired",
    "rate_limited",
    "needs_server",
    "plan_limit",
    "conflict",
    "needs_update",
    "unknown",
]);

/** The session token the phone keeps, sent as a bearer token. */
export async function sessionToken(): Promise<string | null> {
    const db = await openDatabase();
    const row = await db.getFirstAsync<{ token: string }>(
        "SELECT token FROM accounts WHERE token IS NOT NULL AND deleted_at IS NULL LIMIT 1",
    );
    return row?.token ?? null;
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function toError(status: number, body: unknown): ServiceError {
    const shape = (body ?? {}) as { code?: unknown; message?: unknown; retryAfter?: unknown };
    const code =
        typeof shape.code === "string" && CODES.has(shape.code as ServiceErrorCode)
            ? (shape.code as ServiceErrorCode)
            : status === 401
              ? "unauthorized"
              : "unknown";
    const message = typeof shape.message === "string" ? shape.message : UNREADABLE;
    const retryAfter = typeof shape.retryAfter === "number" ? shape.retryAfter : undefined;
    return new ServiceError(code, message, retryAfter === undefined ? {} : { retryAfter });
}

export type RequestOptions = { json?: unknown; auth?: boolean; signal?: AbortSignal };

/** One call to the API. Resolves with the parsed JSON body, or undefined for an empty one. */
export async function request<T>(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    options: RequestOptions = {},
): Promise<T> {
    if (API_URL === null) throw new ServiceError("needs_server", NO_SERVER);
    const flags = networkFlags();
    if (flags.offline) throw new ServiceError("network", OFFLINE_MESSAGE);
    if (flags.slow) await wait(1500 + Math.random() * 1500);
    const headers: Record<string, string> = { accept: "application/json" };
    if (options.auth !== false) {
        const token = await sessionToken();
        if (token === null) throw new ServiceError("unauthorized", "Sign in to continue.");
        headers.authorization = `Bearer ${token}`;
    }
    if (options.json !== undefined) headers["content-type"] = "application/json";
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
    const forward = () => timeout.abort();
    options.signal?.addEventListener("abort", forward);
    let res: Response;
    try {
        res = await fetch(`${API_URL}${path}`, {
            method,
            headers,
            ...(options.json === undefined ? {} : { body: JSON.stringify(options.json) }),
            signal: timeout.signal,
        });
    } catch {
        if (options.signal?.aborted) throw new ServiceError("cancelled", "Cancelled.");
        throw new ServiceError("network", OFFLINE_MESSAGE);
    } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener("abort", forward);
    }
    const text = await res.text().catch(() => "");
    let body: unknown;
    try {
        body = text === "" ? undefined : JSON.parse(text);
    } catch {
        throw new ServiceError("unknown", UNREADABLE);
    }
    if (!res.ok) throw toError(res.status, body);
    return body as T;
}
