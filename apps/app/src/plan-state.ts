import { effectiveState } from "@readaloud/core/plan";
import type { PlanState } from "@readaloud/core/purchases";
import { useEffect, useState } from "react";
import { backend } from "./backend.ts";

/** The plan as the store reports it, refreshed when it changes. Null until it's known. */
export function usePlanState(): PlanState | null {
    const [state, setState] = useState<PlanState | null>(null);
    useEffect(() => {
        let live = true;
        const refresh = () => {
            backend.purchases
                .entitlement()
                .then((entitlement) => {
                    if (live) setState(effectiveState(entitlement, Date.now()));
                })
                .catch(() => undefined);
        };
        refresh();
        const unsubscribe = backend.purchases.onChange(refresh);
        return () => {
            live = false;
            unsubscribe();
        };
    }, []);
    return state;
}
