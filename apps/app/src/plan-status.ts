import { effectiveState, FREE_DOCUMENT_LIMIT, trialDaysLeft } from "@readaloud/core/plan";
import type { Entitlement, PlanState } from "@readaloud/core/purchases";
import { useEffect, useState } from "react";
import { backend } from "./backend.ts";
import { notice } from "./native-prompts.ts";

/** The account's entitlement, kept current with the store's changes. Null until it's known. */
export function useEntitlement(): Entitlement | null {
    const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
    useEffect(() => {
        let live = true;
        backend.purchases.entitlement().then(
            (value) => {
                if (live) setEntitlement(value);
            },
            () => undefined,
        );
        const stop = backend.purchases.onChange((value) => {
            if (live) setEntitlement(value);
        });
        return () => {
            live = false;
            stop();
        };
    }, []);
    return entitlement;
}

/** The plan as the store reports it, kept current. Null until it's known. */
export function usePlanState(): PlanState | null {
    const entitlement = useEntitlement();
    return entitlement === null ? null : planState(entitlement);
}

export function planState(entitlement: Entitlement | null): PlanState {
    return entitlement === null ? "free" : effectiveState(entitlement, Date.now());
}

/** "Free trial, 5 days left", "Yearly plan", "Free, 3 papers" or "Trial ended". */
export function planLine(entitlement: Entitlement | null): string {
    if (entitlement === null) return "";
    const now = Date.now();
    const state = effectiveState(entitlement, now);
    const yearly = entitlement.productId?.endsWith("yearly") ?? true;
    switch (state) {
        case "trial": {
            const days = trialDaysLeft(entitlement, now) ?? 0;
            if (days <= 0) return "Free trial, ends today";
            return `Free trial, ${days} ${days === 1 ? "day" : "days"} left`;
        }
        case "active":
            return yearly ? "Yearly plan" : "Monthly plan";
        case "expired":
            return entitlement.trialStartedAt !== null &&
                entitlement.expiresAt !== null &&
                entitlement.expiresAt - entitlement.trialStartedAt <= 8 * 86_400_000
                ? "Trial ended"
                : "Plan ended";
        case "free":
            return `Free, ${FREE_DOCUMENT_LIMIT} papers`;
    }
}

/** Asks the store for past purchases and says what it found. Rejects with a `ServiceError`. */
export async function restorePurchases(): Promise<void> {
    const restored = await backend.purchases.restore();
    const state = effectiveState(restored, Date.now());
    if (state === "trial" || state === "active") {
        notice("Purchase restored", `Your plan is active on this account: ${planLine(restored)}.`);
    } else {
        notice("Nothing to restore", "No active plan was found for your App Store account.");
    }
}
