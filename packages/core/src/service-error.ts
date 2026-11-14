/**
 * The one error type every backend service rejects with, fake or HTTP. Screens branch on `code`
 * and may show `message`, so messages are written for the person using the app.
 */

export type ServiceErrorCode =
    /** No connection, or the request timed out. Worth retrying. */
    | "network"
    /** Signed out, or the session has ended. The app returns to sign-in. */
    | "unauthorized"
    | "not_found"
    /** The input was wrong: a malformed email, a wrong code, an id that isn't an arXiv id. */
    | "invalid"
    /** A sign-in code that's too old to use. */
    | "expired"
    | "rate_limited"
    /** The feature needs the backend, which this build doesn't have yet. */
    | "needs_server"
    /** The plan doesn't include this; the screen offers the paywall. */
    | "plan_limit"
    | "conflict"
    /** The server only serves a newer document model; the app needs updating to read it. */
    | "needs_update"
    | "cancelled"
    /** Anything unexpected. */
    | "unknown";

const RETRYABLE: ReadonlySet<ServiceErrorCode> = new Set(["network", "rate_limited", "unknown"]);

export class ServiceError extends Error {
    readonly code: ServiceErrorCode;
    readonly retryable: boolean;
    /** Seconds to wait before retrying, for `rate_limited`. */
    readonly retryAfter: number | null;

    constructor(code: ServiceErrorCode, message: string, options: { retryAfter?: number } = {}) {
        super(message);
        this.name = "ServiceError";
        this.code = code;
        this.retryable = RETRYABLE.has(code);
        this.retryAfter = options.retryAfter ?? null;
    }
}

export function isServiceError(error: unknown, code?: ServiceErrorCode): error is ServiceError {
    return error instanceof ServiceError && (code === undefined || error.code === code);
}

/** Wraps anything thrown into a `ServiceError`, keeping one that already is. */
export function toServiceError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error;
    return new ServiceError("unknown", "Something went wrong. Please try again.");
}

/** Called when a listener is no longer wanted. */
export type Unsubscribe = () => void;
