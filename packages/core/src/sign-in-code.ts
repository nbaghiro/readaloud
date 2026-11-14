/** The rules for email sign-in codes, shared by the fake account service and its tests. */

export const CODE_LENGTH = 6;
export const CODE_TTL_MS = 10 * 60_000;
export const RESEND_AFTER_MS = 30_000;
export const MAX_ATTEMPTS = 5;

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

export function isEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

/** Keeps the digits of what was typed or pasted, at most six. */
export function cleanCode(input: string): string {
    return input.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export type StoredCode = { code: string; expiresAt: number; attempts: number };

export type CodeCheck = "ok" | "missing" | "expired" | "too_many" | "wrong";

export function checkCode(stored: StoredCode | null, code: string, now: number): CodeCheck {
    if (stored === null) return "missing";
    if (stored.attempts >= MAX_ATTEMPTS) return "too_many";
    if (now >= stored.expiresAt) return "expired";
    return cleanCode(code) === stored.code ? "ok" : "wrong";
}

/** Seconds until another code can be sent, 0 when it can be now. */
export function resendWait(sentAt: number | null, now: number): number {
    if (sentAt === null) return 0;
    return Math.max(0, Math.ceil((sentAt + RESEND_AFTER_MS - now) / 1000));
}

/** Whole seconds until `at`, 0 once it has passed: the resend countdown from `resendAt`. */
export function secondsUntil(at: number | null, now: number): number {
    if (at === null) return 0;
    return Math.max(0, Math.ceil((at - now) / 1000));
}
