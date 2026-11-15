import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Appearance, Easing, StyleSheet } from "react-native";
import { SPLASH_SIZE } from "./brand.ts";
import { JournalMark, MARK_COLORS, MARK_LINES, markMotion } from "./journal-mark.tsx";
import { EASE } from "./motion.ts";

// Held until this view has drawn the same frame, so the hand-off doesn't flash.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Where the native splash leaves the pages: a few degrees short of flat. */
const CLOSED = 0.94;
const OPEN_MS = 420;
const LINE_MS = 170;
const WASH = { at: 400, ms: 240 };
/** When the drawing is done and the mark may fade, if the app is ready. */
const DRAWN_MS = 660;
const FADE_MS = 260;

/** How long the splash waits for a first screen that claimed its mark before fading anyway. */
const HANDOFF_WAIT_MS = 1200;

/**
 * The mark's hand-off to a first screen that shows the same mark (sign-in). The screen claims it
 * while the splash still shows, sets its own mark over the splash's and says so; the splash then
 * goes in one frame instead of fading, and the screen moves the mark to its place.
 */
type Handoff = {
    claimed: boolean;
    placed: boolean;
    gone: boolean;
    /** Null until the splash has asked whether Reduce Motion is on. */
    reduce: boolean | null;
};

let handoff: Handoff = { claimed: false, placed: false, gone: false, reduce: null };
const listeners = new Set<() => void>();

function updateHandoff(change: Partial<Handoff>): void {
    handoff = { ...handoff, ...change };
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** The hand-off's state, for the screen that claimed the mark. */
export function useSplashHandoff(): Handoff {
    return useSyncExternalStore(subscribe, () => handoff);
}

/** True when the splash still shows, so the caller can take its mark over. */
export function claimSplashMark(): boolean {
    if (handoff.gone) return false;
    updateHandoff({ claimed: true });
    return true;
}

/** The claiming screen's mark now sits exactly over the splash's. */
export function placeSplashMark(): void {
    updateHandoff({ placed: true });
}

/**
 * The launch splash. It starts on the native splash's frame, opens the pages, draws the lines in
 * reading order and lights one, then fades once the first screen is ready. With Reduce Motion on,
 * the lines fade in and the mark fades out, with no movement. A first screen that claims the
 * mark takes it over instead of the fade.
 */
export function Splash({ ready }: { ready: boolean }) {
    const [colors] = useState(
        () => MARK_COLORS[Appearance.getColorScheme() === "dark" ? "dark" : "light"],
    );
    const [done, setDone] = useState(false);
    const [drawn, setDrawn] = useState(false);
    const started = useRef(false);
    const { claimed, placed } = useSplashHandoff();
    const reduced = useRef(false);
    const [motion] = useState(() => markMotion(false, CLOSED));
    const { open, marks, wash, lines } = motion;
    const [{ fade, size }] = useState(() => ({
        fade: new Animated.Value(1),
        size: new Animated.Value(1),
    }));

    const start = () => {
        if (started.current) return;
        started.current = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .catch(() => false)
            .then((reduce) => {
                updateHandoff({ reduce });
                requestAnimationFrame(() => {
                    SplashScreen.hide();
                    const all = MARK_LINES;
                    if (reduce) {
                        reduced.current = true;
                        wash.setValue(1);
                        lines.forEach((line) => line.setValue(1));
                        marks.setValue(0);
                        Animated.timing(marks, {
                            toValue: 1,
                            duration: 200,
                            easing: EASE,
                            useNativeDriver: true,
                        }).start(() => setDrawn(true));
                        return;
                    }
                    Animated.parallel([
                        Animated.timing(open, {
                            toValue: 1,
                            duration: OPEN_MS,
                            easing: EASE,
                            useNativeDriver: true,
                        }),
                        ...all.map((line, i) =>
                            Animated.timing(lines[i]!, {
                                toValue: 1,
                                delay: line.at,
                                duration: LINE_MS,
                                easing: Easing.out(Easing.quad),
                                useNativeDriver: true,
                            }),
                        ),
                        Animated.timing(wash, {
                            toValue: 1,
                            delay: WASH.at,
                            duration: WASH.ms,
                            easing: EASE,
                            useNativeDriver: true,
                        }),
                    ]).start();
                    setTimeout(() => setDrawn(true), DRAWN_MS);
                });
            });
    };

    useEffect(() => {
        if (!ready || !drawn) return;
        const finish = () => {
            setDone(true);
            updateHandoff({ gone: true });
        };
        const fadeOut = () => {
            const out = { toValue: 0, duration: FADE_MS, easing: EASE, useNativeDriver: true };
            Animated.parallel([
                Animated.timing(fade, out),
                ...(reduced.current ? [] : [Animated.timing(size, { ...out, toValue: 0.97 })]),
            ]).start(finish);
        };
        if (!claimed || reduced.current) {
            fadeOut();
            return;
        }
        if (placed) {
            finish();
            return;
        }
        const timer = setTimeout(fadeOut, HANDOFF_WAIT_MS);
        return () => clearTimeout(timer);
    }, [ready, drawn, claimed, placed, fade, size]);

    if (done) return null;

    return (
        <Animated.View
            pointerEvents="none"
            onLayout={start}
            style={[styles.fill, { backgroundColor: colors.paper, opacity: fade }]}
        >
            <Animated.View style={{ transform: [{ scale: size }] }}>
                <JournalMark size={SPLASH_SIZE} colors={colors} motion={motion} />
            </Animated.View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    fill: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
