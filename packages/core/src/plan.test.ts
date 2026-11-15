import { describe, expect, it } from "vitest";
import type { Entitlement } from "./purchases.ts";
import {
    advanceEntitlement,
    canAddDocument,
    canOpenDocument,
    canScan,
    canUseVoice,
    capabilities,
    effectiveState,
    maxSpeed,
    trialDaysLeft,
    trialTimeline,
} from "./plan.ts";

const DAY = 86_400_000;
const now = 100 * DAY;
const entitlement = (patch: Partial<Entitlement>): Entitlement => ({
    state: "free",
    productId: null,
    expiresAt: null,
    willRenew: false,
    trialStartedAt: null,
    ...patch,
});

describe("effectiveState", () => {
    it("keeps a current plan", () => {
        expect(effectiveState(entitlement({ state: "trial", expiresAt: now + DAY }), now)).toBe(
            "trial",
        );
        expect(effectiveState(entitlement({ state: "free" }), now)).toBe("free");
        expect(effectiveState(entitlement({ state: "expired" }), now)).toBe("expired");
    });

    it("ends a lapsed period unless it renews", () => {
        const lapsed = { state: "trial" as const, expiresAt: now - 1 };
        expect(effectiveState(entitlement(lapsed), now)).toBe("expired");
        expect(effectiveState(entitlement({ ...lapsed, willRenew: true }), now)).toBe("active");
    });
});

describe("gating", () => {
    it("lets a full plan do everything", () => {
        for (const state of ["trial", "active"] as const) {
            expect(canAddDocument(state, 500)).toBe(true);
            expect(canUseVoice(state, "lin")).toBe(true);
            expect(maxSpeed(state)).toBe(4);
            expect(canScan(state)).toBe(true);
        }
    });

    it("limits free and expired the same way", () => {
        for (const state of ["free", "expired"] as const) {
            expect(canAddDocument(state, 2)).toBe(true);
            expect(canAddDocument(state, 3)).toBe(false);
            expect(canUseVoice(state, "theo")).toBe(true);
            expect(canUseVoice(state, "maren")).toBe(true);
            expect(canUseVoice(state, "priya")).toBe(false);
            expect(maxSpeed(state)).toBe(2);
            expect(canScan(state)).toBe(false);
            expect(canOpenDocument(state)).toBe(true);
            expect(capabilities(state).documentLimit).toBe(3);
        }
    });
});

describe("trial", () => {
    it("counts days left, rounding up", () => {
        const trial = entitlement({ state: "trial", expiresAt: now + 4.5 * DAY });
        expect(trialDaysLeft(trial, now)).toBe(5);
        expect(
            trialDaysLeft(entitlement({ state: "active", expiresAt: now + DAY }), now),
        ).toBeNull();
    });

    it("dates the timeline", () => {
        expect(trialTimeline(now)).toEqual([
            { day: 0, at: now, kind: "start" },
            { day: 5, at: now + 5 * DAY, kind: "reminder" },
            { day: 7, at: now + 7 * DAY, kind: "renewal" },
        ]);
        expect(trialTimeline(now, 3)[1]?.day).toBe(1);
    });
});

describe("advanceEntitlement", () => {
    const period = () => 30 * DAY;

    it("leaves a current plan as it is", () => {
        const current = entitlement({ state: "active", expiresAt: now + DAY, willRenew: true });
        expect(advanceEntitlement(current, now, period)).toBe(current);
    });

    it("expires a trial that ended without renewing", () => {
        const ended = entitlement({ state: "trial", expiresAt: now - DAY, willRenew: false });
        expect(advanceEntitlement(ended, now, period)).toMatchObject({
            state: "expired",
            willRenew: false,
        });
    });

    it("renews by whole periods past now", () => {
        const ended = entitlement({ state: "active", expiresAt: now - 45 * DAY, willRenew: true });
        const next = advanceEntitlement(ended, now, period);
        expect(next.state).toBe("active");
        expect(next.expiresAt).toBe(now + 15 * DAY);
    });
});
