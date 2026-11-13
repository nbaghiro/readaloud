import type { PurchasesService } from "@readaloud/core/purchases";
import { notBuilt } from "./not-built.ts";

export function revenueCatPurchases(_apiKey: string): PurchasesService {
    return {
        kind: "revenuecat",
        identify: notBuilt,
        entitlement: notBuilt,
        offers: notBuilt,
        buy: notBuilt,
        restore: notBuilt,
        manageUrl: () => "https://apps.apple.com/account/subscriptions",
        onChange: () => () => {},
    };
}
