import type { Entitlement, Offer, PlanState, PurchasesService } from "@readaloud/core/purchases";
import { effectiveState, TRIAL_DAYS } from "@readaloud/core/plan";
import { ServiceError } from "@readaloud/core/service-error";
import { BRAND } from "./brand.ts";
import { offline, serverDatabase, toFakeError, wait } from "./fake-server.ts";

/**
 * Purchases without a store, used when there's no RevenueCat key. The state lives in the
 * account's fake server row, so it follows the account like a real entitlement. Prices are the
 * design's placeholders and are noted under the plans on the paywall.
 */

const DAY = 86_400_000;
const YEAR = 365 * DAY;

/** Placeholder product ids until the store listing exists. */
export const PRODUCT_IDS = {
    year: `${BRAND.bundleId}.yearly`,
    month: `${BRAND.bundleId}.monthly`,
} as const;

/** Placeholder prices from the design, not real prices. */
const PLACEHOLDER_OFFERS: Offer[] = [
    {
        id: "year",
        period: "year",
        price: "$59.99",
        pricePerMonth: "$5.00 a month",
        trialDays: TRIAL_DAYS,
        placeholder: true,
    },
    {
        id: "month",
        period: "month",
        price: "$9.99",
        pricePerMonth: null,
        trialDays: TRIAL_DAYS,
        placeholder: true,
    },
];

const FREE: Entitlement = {
    state: "free",
    productId: null,
    expiresAt: null,
    willRenew: false,
    trialStartedAt: null,
};

/**
 * An entitlement in a given state: a trial `days` in, an active yearly plan, or one that
 * expired `days` ago. Demo accounts start from this and the dev tools switch with it.
 */
export function planFor(state: PlanState, days: number, now: number): Entitlement {
    switch (state) {
        case "trial":
            return {
                state,
                productId: PRODUCT_IDS.year,
                trialStartedAt: now - days * DAY,
                expiresAt: now + (TRIAL_DAYS - days) * DAY,
                willRenew: true,
            };
        case "active":
            return {
                state,
                productId: PRODUCT_IDS.year,
                trialStartedAt: now - 60 * DAY,
                expiresAt: now + 300 * DAY,
                willRenew: true,
            };
        case "expired":
            return {
                state,
                productId: PRODUCT_IDS.year,
                trialStartedAt: now - (days + TRIAL_DAYS) * DAY,
                expiresAt: now - days * DAY,
                willRenew: false,
            };
        case "free":
            return FREE;
    }
}

/** A period that ended moves on, as the store would have moved it. */
function advanced(entitlement: Entitlement, now: number): Entitlement {
    const state = effectiveState(entitlement, now);
    if (state === entitlement.state) return entitlement;
    if (state === "expired") return { ...entitlement, state, willRenew: false };
    let expiresAt = entitlement.expiresAt ?? now;
    while (expiresAt <= now)
        expiresAt += entitlement.productId === PRODUCT_IDS.month ? 30 * DAY : YEAR;
    return { ...entitlement, state, expiresAt };
}

let accountId: string | null = null;
const listeners = new Set<(entitlement: Entitlement) => void>();

async function read(): Promise<Entitlement> {
    if (accountId === null) return FREE;
    const db = await serverDatabase();
    const row = await db.getFirstAsync<{ plan_json: string }>(
        "SELECT plan_json FROM server_accounts WHERE id = ?",
        accountId,
    );
    if (row === null) return FREE;
    const stored = JSON.parse(row.plan_json) as Entitlement;
    const now = Date.now();
    const current = advanced(stored, now);
    if (current !== stored) await write(current);
    return current;
}

async function write(entitlement: Entitlement): Promise<void> {
    if (accountId === null) return;
    const db = await serverDatabase();
    await db.runAsync(
        "UPDATE server_accounts SET plan_json = ?, updated_at = ? WHERE id = ?",
        JSON.stringify(entitlement),
        Date.now(),
        accountId,
    );
}

function announce(entitlement: Entitlement): void {
    for (const listener of listeners) listener(entitlement);
}

/** The dev tools' plan switch: free, trial (day 2), active, or expired three days ago. */
export async function setStubPlan(state: PlanState): Promise<Entitlement> {
    const days = state === "trial" ? 2 : state === "expired" ? 3 : 0;
    const entitlement = planFor(state, days, Date.now());
    await write(entitlement);
    announce(entitlement);
    return entitlement;
}

export const stubPurchases: PurchasesService = {
    kind: "stub",

    identify: async (id) => {
        accountId = id;
        announce(await read());
    },

    entitlement: () => read().catch((error: unknown) => Promise.reject(toFakeError(error))),

    offers: async () => PLACEHOLDER_OFFERS,

    buy: async (offerId) => {
        try {
            offline();
            await wait(600);
            if (accountId === null) {
                throw new ServiceError("unauthorized", "Sign in to start a plan.");
            }
            const offer = PLACEHOLDER_OFFERS.find((candidate) => candidate.id === offerId);
            if (offer === undefined) {
                throw new ServiceError("unknown", "That plan isn't available right now.");
            }
            const current = await read();
            if (current.state === "trial" || current.state === "active") return current;
            const now = Date.now();
            const productId = offer.period === "year" ? PRODUCT_IDS.year : PRODUCT_IDS.month;
            // The free trial is an introductory offer, so it's given once per account.
            const next: Entitlement =
                current.trialStartedAt === null
                    ? {
                          state: "trial",
                          productId,
                          trialStartedAt: now,
                          expiresAt: now + TRIAL_DAYS * DAY,
                          willRenew: true,
                      }
                    : {
                          state: "active",
                          productId,
                          trialStartedAt: current.trialStartedAt,
                          expiresAt: now + (offer.period === "year" ? YEAR : 30 * DAY),
                          willRenew: true,
                      };
            await write(next);
            announce(next);
            return next;
        } catch (error) {
            throw toFakeError(error);
        }
    },

    restore: async () => {
        try {
            offline();
            await wait(600);
            return await read();
        } catch (error) {
            throw toFakeError(error);
        }
    },

    manageUrl: () => "https://apps.apple.com/account/subscriptions",

    onChange: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
