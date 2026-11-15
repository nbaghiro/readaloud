import type { Entitlement, PlanState } from "./purchases.ts";

/**
 * What each plan allows. Free and expired share the limits; expired keeps every paper already in
 * the library open and playable, and a locked control stays visible and opens the paywall.
 */

export const FREE_DOCUMENT_LIMIT = 3;
export const FREE_VOICES: readonly string[] = ["theo", "maren"];
export const FREE_MAX_SPEED = 2;
export const FULL_MAX_SPEED = 4;
export const TRIAL_DAYS = 7;
export const REMINDER_DAY = 5;

const DAY_MS = 86_400_000;

export type Capabilities = {
    /** Null means no limit. */
    documentLimit: number | null;
    voices: "all" | readonly string[];
    maxSpeed: number;
    scanning: boolean;
};

/**
 * The state to act on now. A cached trial or active entitlement whose period has ended is
 * expired unless it renews, in which case the store has renewed it.
 */
export function effectiveState(entitlement: Entitlement, now: number): PlanState {
    const { state, expiresAt, willRenew } = entitlement;
    if (state !== "trial" && state !== "active") return state;
    if (expiresAt === null || expiresAt > now) return state;
    return willRenew ? "active" : "expired";
}

function isFull(state: PlanState): boolean {
    return state === "trial" || state === "active";
}

export function capabilities(state: PlanState): Capabilities {
    if (isFull(state)) {
        return { documentLimit: null, voices: "all", maxSpeed: FULL_MAX_SPEED, scanning: true };
    }
    return {
        documentLimit: FREE_DOCUMENT_LIMIT,
        voices: FREE_VOICES,
        maxSpeed: FREE_MAX_SPEED,
        scanning: false,
    };
}

/** Whether one more paper can be added to a library that holds `count`. */
export function canAddDocument(state: PlanState, count: number): boolean {
    const limit = capabilities(state).documentLimit;
    return limit === null || count < limit;
}

export function canUseVoice(state: PlanState, voiceId: string): boolean {
    const voices = capabilities(state).voices;
    return voices === "all" || voices.includes(voiceId);
}

export function maxSpeed(state: PlanState): number {
    return capabilities(state).maxSpeed;
}

export function canScan(state: PlanState): boolean {
    return capabilities(state).scanning;
}

/** Papers already in the library always open, whatever the plan. */
export function canOpenDocument(_state: PlanState): boolean {
    return true;
}

/** Whole days left in a trial, rounded up, or null outside a trial. */
export function trialDaysLeft(entitlement: Entitlement, now: number): number | null {
    if (effectiveState(entitlement, now) !== "trial" || entitlement.expiresAt === null) return null;
    return Math.max(0, Math.ceil((entitlement.expiresAt - now) / DAY_MS));
}

export type TimelineStep = { day: number; at: number; kind: "start" | "reminder" | "renewal" };

/** The paywall's dated timeline: today, the reminder on day 5 and the plan starting on day 7. */
export function trialTimeline(startedAt: number, trialDays: number = TRIAL_DAYS): TimelineStep[] {
    const reminderDay = Math.min(REMINDER_DAY, Math.max(0, trialDays - 2));
    return [
        { day: 0, at: startedAt, kind: "start" },
        { day: reminderDay, at: startedAt + reminderDay * DAY_MS, kind: "reminder" },
        { day: trialDays, at: startedAt + trialDays * DAY_MS, kind: "renewal" },
    ];
}

/**
 * A stored entitlement moved on to `now`, as the store would have moved it: a period that ended
 * becomes expired, or, when it renews, active with its end pushed past now by whole periods.
 * Returns the same object when nothing changed.
 */
export function advanceEntitlement(
    entitlement: Entitlement,
    now: number,
    periodMs: (productId: string | null) => number,
): Entitlement {
    const state = effectiveState(entitlement, now);
    const ended = entitlement.expiresAt !== null && entitlement.expiresAt <= now;
    if (state === entitlement.state && (state !== "active" || !ended)) return entitlement;
    if (state === "expired") return { ...entitlement, state, willRenew: false };
    const period = Math.max(DAY_MS, periodMs(entitlement.productId));
    let expiresAt = entitlement.expiresAt ?? now;
    while (expiresAt <= now) expiresAt += period;
    return { ...entitlement, state, expiresAt };
}
