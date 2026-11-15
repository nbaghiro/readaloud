/**
 * The /get/ page's client code: sends a visitor to their store once its listing is live, and
 * otherwise posts the waitlist form. The endpoint contract is in `.docs/site.md`.
 */
import { APP_STORE_URL, PLAY_STORE_URL, WAITLIST_URL } from "./site.ts";

export type Platform = "ios" | "android";

export type WaitlistEntry = {
    email: string;
    platform: Platform | null;
    /** The page the form was sent from, such as "/get/". */
    source: string;
};

export type WaitlistResult = "joined" | "invalid" | "failed";

/** The phone a visitor is browsing on, from the user agent, or null on anything else. */
export function platformOf(userAgent: string): Platform | null {
    if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
    if (/Android/.test(userAgent)) return "android";
    return null;
}

/** The store to send a visitor to straight away: only their own store, and only when it's set. */
export function storeFor(platform: Platform | null): string | null {
    if (platform === "ios") return APP_STORE_URL ?? null;
    if (platform === "android") return PLAY_STORE_URL ?? null;
    return null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function joinWaitlist(entry: WaitlistEntry): Promise<WaitlistResult> {
    if (!EMAIL.test(entry.email)) return "invalid";
    if (!WAITLIST_URL) return "failed";
    try {
        const res = await fetch(WAITLIST_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(entry),
        });
        if (res.ok) return "joined";
        return res.status === 400 || res.status === 422 ? "invalid" : "failed";
    } catch {
        return "failed";
    }
}
