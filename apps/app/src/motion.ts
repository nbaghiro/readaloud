import { useEffect, useState } from "react";
import { AccessibilityInfo, Easing } from "react-native";

/** Journal's one curve, `cubic-bezier(.2, .7, .2, 1)`, and the durations in the design. */
export const EASE = Easing.bezier(0.2, 0.7, 0.2, 1);

export const DURATION = {
    wash: 250,
    band: 300,
    sheet: 320,
    caret: 200,
    toggle: 220,
    toast: 250,
    press: 120,
    arrive: 420,
} as const;

/** Whether Reduce Motion is on. With it on, every change is instant. */
export function useReduceMotion(): boolean {
    const [reduce, setReduce] = useState(false);
    useEffect(() => {
        let live = true;
        AccessibilityInfo.isReduceMotionEnabled().then(
            (value) => {
                if (live) setReduce(value);
            },
            () => undefined,
        );
        const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
        return () => {
            live = false;
            subscription.remove();
        };
    }, []);
    return reduce;
}

/** A duration that drops to zero with Reduce Motion on. */
export function useDuration(ms: number): number {
    return useReduceMotion() ? 0 : ms;
}
