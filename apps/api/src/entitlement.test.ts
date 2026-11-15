import { describe, expect, test } from "vitest";
import { db } from "./db.ts";
import { readEntitlement, writeEntitlement } from "./entitlement.ts";
import { call, newAccount } from "./testing.ts";

const DAY = 86_400_000;

describe("the entitlement mirror", () => {
    test("starts free, and the development purchase gives the trial once", async () => {
        const { token } = await newAccount();
        expect((await call("GET", "/v1/entitlement", { token })).body.state).toBe("free");
        const json = { productId: "app.readaloud.yearly", period: "year" };
        const trial = await call("POST", "/v1/entitlement/dev-purchase", { token, json });
        expect(trial.body.state).toBe("trial");
        expect(trial.body.trialStartedAt).not.toBe(null);
    });

    test("a trial that ended without renewing reads as expired", async () => {
        const { accountId } = await newAccount();
        await writeEntitlement(db, accountId, {
            state: "trial",
            productId: "app.readaloud.yearly",
            expiresAt: Date.now() - DAY,
            willRenew: false,
            trialStartedAt: Date.now() - 8 * DAY,
        });
        expect((await readEntitlement(db, accountId)).state).toBe("expired");
    });

    test("RevenueCat's webhook needs its secret and updates the account", async () => {
        const { token, accountId } = await newAccount();
        const event = {
            type: "INITIAL_PURCHASE",
            app_user_id: accountId,
            product_id: "app.readaloud.monthly",
            period_type: "NORMAL",
            expiration_at_ms: Date.now() + 30 * DAY,
        };
        const refused = await call("POST", "/v1/webhooks/revenuecat", { json: { event } });
        expect(refused.status).toBe(401);
        const ok = await call("POST", "/v1/webhooks/revenuecat", {
            json: { event },
            headers: { authorization: "test-webhook-auth" },
        });
        expect(ok.body).toEqual({ ok: true, applied: true });
        const now = await call("GET", "/v1/entitlement", { token });
        expect(now.body).toMatchObject({ state: "active", productId: "app.readaloud.monthly" });
    });
});
