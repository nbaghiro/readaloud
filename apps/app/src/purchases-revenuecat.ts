import type { Entitlement, Offer, PurchasesService } from "@readaloud/core/purchases";
import { ServiceError } from "@readaloud/core/service-error";
import Purchases, {
    INTRO_ELIGIBILITY_STATUS,
    PURCHASES_ERROR_CODE,
    type CustomerInfo,
    type PurchasesError,
    type PurchasesPackage,
} from "react-native-purchases";

/**
 * The subscription through RevenueCat: entitlement `full`, offering `default` with the monthly
 * and annual packages, each with a seven day free trial as its introductory offer. An offer's
 * `trialDays` is null when this Apple ID can't have the trial.
 */

const ENTITLEMENT = "full";

function toEntitlement(info: CustomerInfo): Entitlement {
    const active = info.entitlements.active[ENTITLEMENT];
    const ever = info.entitlements.all[ENTITLEMENT];
    if (active !== undefined) {
        const trial = active.periodType === "TRIAL";
        return {
            state: trial ? "trial" : "active",
            productId: active.productIdentifier,
            expiresAt: active.expirationDateMillis,
            willRenew: active.willRenew,
            trialStartedAt: trial ? active.latestPurchaseDateMillis : null,
        };
    }
    if (ever !== undefined) {
        return {
            state: "expired",
            productId: ever.productIdentifier,
            expiresAt: ever.expirationDateMillis,
            willRenew: false,
            trialStartedAt: null,
        };
    }
    return {
        state: "free",
        productId: null,
        expiresAt: null,
        willRenew: false,
        trialStartedAt: null,
    };
}

function trialDays(pack: PurchasesPackage): number | null {
    const intro = pack.product.introPrice;
    if (intro === null || intro.price !== 0) return null;
    const unit = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }[intro.periodUnit] ?? 0;
    return unit * intro.periodNumberOfUnits * Math.max(1, intro.cycles) || null;
}

function isPurchasesError(error: unknown): error is PurchasesError {
    return typeof error === "object" && error !== null && "code" in error && "message" in error;
}

function toError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error;
    if (isPurchasesError(error)) {
        if (error.code === PURCHASES_ERROR_CODE.NETWORK_ERROR) {
            return new ServiceError(
                "network",
                "You're offline. Check your connection and try again.",
            );
        }
        return new ServiceError("unknown", error.message);
    }
    return new ServiceError("unknown", "The App Store didn't respond. Please try again.");
}

function isCancelled(error: unknown): boolean {
    return (
        isPurchasesError(error) &&
        (error.userCancelled === true ||
            error.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR)
    );
}

export function revenueCatPurchases(apiKey: string): PurchasesService {
    Purchases.configure({ apiKey });
    const packages = new Map<string, PurchasesPackage>();

    const loadOffers = async (): Promise<Offer[]> => {
        const offerings = await Purchases.getOfferings();
        const offering = offerings.all.default ?? offerings.current;
        const offers: Offer[] = [];
        const candidates = [
            ["year", offering?.annual ?? null],
            ["month", offering?.monthly ?? null],
        ] as const;
        // Apple decides trial eligibility per Apple ID. Unknown counts as not eligible, so the
        // paywall never promises a trial the store won't give.
        const eligibility = await Purchases.checkTrialOrIntroductoryPriceEligibility(
            candidates.flatMap(([, pack]) => (pack === null ? [] : [pack.product.identifier])),
        ).catch(() => ({}) as Record<string, { status: INTRO_ELIGIBILITY_STATUS }>);
        for (const [period, pack] of candidates) {
            if (pack === null) continue;
            const eligible =
                eligibility[pack.product.identifier]?.status ===
                INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE;
            packages.set(period, pack);
            offers.push({
                id: period,
                period,
                price: pack.product.priceString,
                pricePerMonth:
                    period === "year" && pack.product.pricePerMonthString
                        ? `${pack.product.pricePerMonthString} a month`
                        : null,
                trialDays: eligible ? trialDays(pack) : null,
                placeholder: false,
            });
        }
        return offers;
    };

    return {
        kind: "revenuecat",

        identify: async (accountId) => {
            try {
                if (accountId === null) {
                    if (!(await Purchases.isAnonymous())) await Purchases.logOut();
                } else {
                    await Purchases.logIn(accountId);
                }
            } catch (error) {
                throw toError(error);
            }
        },

        entitlement: async () => {
            try {
                return toEntitlement(await Purchases.getCustomerInfo());
            } catch (error) {
                throw toError(error);
            }
        },

        offers: async () => {
            try {
                return await loadOffers();
            } catch (error) {
                throw toError(error);
            }
        },

        buy: async (offerId) => {
            try {
                if (!packages.has(offerId)) await loadOffers();
                const pack = packages.get(offerId);
                if (pack === undefined) {
                    throw new ServiceError("unknown", "That plan isn't available right now.");
                }
                const result = await Purchases.purchasePackage(pack);
                return toEntitlement(result.customerInfo);
            } catch (error) {
                if (isCancelled(error)) return toEntitlement(await Purchases.getCustomerInfo());
                throw toError(error);
            }
        },

        restore: async () => {
            try {
                return toEntitlement(await Purchases.restorePurchases());
            } catch (error) {
                throw toError(error);
            }
        },

        manageUrl: () => "https://apps.apple.com/account/subscriptions",

        onChange: (listener) => {
            const forward = (info: CustomerInfo) => listener(toEntitlement(info));
            Purchases.addCustomerInfoUpdateListener(forward);
            return () => {
                Purchases.removeCustomerInfoUpdateListener(forward);
            };
        },
    };
}
