import type { Entitlement, Offer, PurchasesService } from "@readaloud/core/purchases";
import { TRIAL_DAYS } from "@readaloud/core/plan";
import { ServiceError } from "@readaloud/core/service-error";
import { request } from "./api.ts";
import { BRAND } from "./brand.ts";

/**
 * Purchases without a store, used when there's no RevenueCat key. The plan is the server's mirror
 * of the account's entitlement, so it follows the account; a purchase goes to the API's
 * development stand-in for the store. Prices are the design's placeholders and are noted under the
 * plans on the paywall.
 */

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

let accountId: string | null = null;
const listeners = new Set<(entitlement: Entitlement) => void>();

async function read(): Promise<Entitlement> {
    if (accountId === null) return FREE;
    return request<Entitlement>("GET", "/v1/entitlement");
}

function announce(entitlement: Entitlement): void {
    for (const listener of listeners) listener(entitlement);
}

export const stubPurchases: PurchasesService = {
    kind: "stub",

    identify: async (id) => {
        accountId = id;
        announce(await read());
    },

    entitlement: () => read(),

    offers: async () => PLACEHOLDER_OFFERS,

    buy: async (offerId) => {
        if (accountId === null) throw new ServiceError("unauthorized", "Sign in to start a plan.");
        const offer = PLACEHOLDER_OFFERS.find((candidate) => candidate.id === offerId);
        if (offer === undefined) {
            throw new ServiceError("unknown", "That plan isn't available right now.");
        }
        const productId = offer.period === "year" ? PRODUCT_IDS.year : PRODUCT_IDS.month;
        const next = await request<Entitlement>("POST", "/v1/entitlement/dev-purchase", {
            json: { productId, period: offer.period },
        });
        announce(next);
        return next;
    },

    restore: () => read(),

    manageUrl: () => "https://apps.apple.com/account/subscriptions",

    onChange: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
