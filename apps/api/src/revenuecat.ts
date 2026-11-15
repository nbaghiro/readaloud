import type { Entitlement } from "@readaloud/core/purchases";
import { z } from "zod";

/**
 * RevenueCat's webhook events, as far as the entitlement mirror needs them. The app's user id in
 * RevenueCat is the account id, so `app_user_id` names the account.
 */

export const RevenueCatEvent = z.object({
    type: z.string(),
    app_user_id: z.string(),
    product_id: z.string().nullish(),
    period_type: z.string().nullish(),
    purchased_at_ms: z.number().nullish(),
    expiration_at_ms: z.number().nullish(),
});
export type RevenueCatEvent = z.infer<typeof RevenueCatEvent>;

const STARTS = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION"]);

/** The entitlement after an event, or null when the event doesn't change it. */
export function applyEvent(current: Entitlement, event: RevenueCatEvent): Entitlement | null {
    if (STARTS.has(event.type)) {
        const trial = event.period_type === "TRIAL";
        return {
            state: trial ? "trial" : "active",
            productId: event.product_id ?? current.productId,
            expiresAt: event.expiration_at_ms ?? null,
            willRenew: true,
            trialStartedAt: trial
                ? (current.trialStartedAt ?? event.purchased_at_ms ?? null)
                : current.trialStartedAt,
        };
    }
    if (event.type === "CANCELLATION") return { ...current, willRenew: false };
    if (event.type === "EXPIRATION") return { ...current, state: "expired", willRenew: false };
    return null;
}
