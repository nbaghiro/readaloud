import type { Entitlement } from "@readaloud/core/purchases";
import { describe, expect, test } from "vitest";
import { applyEvent } from "./revenuecat.ts";

const FREE: Entitlement = {
    state: "free",
    productId: null,
    expiresAt: null,
    willRenew: false,
    trialStartedAt: null,
};

const event = (type: string, extra: object = {}) => ({ type, app_user_id: "a", ...extra });

describe("applyEvent", () => {
    test("a first purchase in its trial starts the trial", () => {
        const next = applyEvent(
            FREE,
            event("INITIAL_PURCHASE", {
                product_id: "yearly",
                period_type: "TRIAL",
                purchased_at_ms: 10,
                expiration_at_ms: 20,
            }),
        );
        expect(next).toEqual({
            state: "trial",
            productId: "yearly",
            expiresAt: 20,
            willRenew: true,
            trialStartedAt: 10,
        });
    });

    test("a renewal keeps when the trial started", () => {
        const trial = { ...FREE, state: "trial" as const, trialStartedAt: 10 };
        const next = applyEvent(trial, event("RENEWAL", { period_type: "NORMAL" }));
        expect(next?.state).toBe("active");
        expect(next?.trialStartedAt).toBe(10);
    });

    test("cancelling stops renewal and expiring ends the plan", () => {
        const active = { ...FREE, state: "active" as const, willRenew: true };
        expect(applyEvent(active, event("CANCELLATION"))).toMatchObject({
            state: "active",
            willRenew: false,
        });
        expect(applyEvent(active, event("EXPIRATION"))?.state).toBe("expired");
    });

    test("other events change nothing", () => {
        expect(applyEvent(FREE, event("BILLING_ISSUE"))).toBe(null);
    });
});
