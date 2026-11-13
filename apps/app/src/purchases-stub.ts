import type { PurchasesService } from "@readaloud/core/purchases";
import { notBuilt } from "./not-built.ts";

export const stubPurchases: PurchasesService = {
    kind: "stub",
    identify: notBuilt,
    entitlement: notBuilt,
    offers: notBuilt,
    buy: notBuilt,
    restore: notBuilt,
    manageUrl: () => "https://apps.apple.com/account/subscriptions",
    onChange: () => () => {},
};
