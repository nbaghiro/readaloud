import type { Unsubscribe } from "./service-error.ts";

/**
 * The subscription, through RevenueCat when it has a key and a local stub otherwise. What a plan
 * allows is decided by the pure functions in `plan.ts`, not here.
 */

export type PlanState = "free" | "trial" | "active" | "expired";

export type Entitlement = {
    state: PlanState;
    productId: string | null;
    /** When the trial or the current period ends. */
    expiresAt: number | null;
    willRenew: boolean;
    /** When the free trial started, for the dated timeline. */
    trialStartedAt: number | null;
};

export type Offer = {
    id: string;
    period: "month" | "year";
    /** Localised, as the store gives it: "$59.99". */
    price: string;
    /** "$5.00 a month" for a yearly plan, or null. */
    pricePerMonth: string | null;
    trialDays: number | null;
    /** True for the stub's made-up prices, which the paywall labels "placeholder". */
    placeholder: boolean;
};

export interface PurchasesService {
    readonly kind: "revenuecat" | "stub";
    /** Links purchases to the signed-in account. Called after sign-in, and with null on sign-out. */
    identify(accountId: string | null): Promise<void>;
    entitlement(): Promise<Entitlement>;
    offers(): Promise<Offer[]>;
    /** Resolves with the new entitlement. A purchase the person cancels resolves unchanged. */
    buy(offerId: string): Promise<Entitlement>;
    restore(): Promise<Entitlement>;
    /** The App Store's subscription page, opened from Settings. */
    manageUrl(): string;
    onChange(listener: (entitlement: Entitlement) => void): Unsubscribe;
}
