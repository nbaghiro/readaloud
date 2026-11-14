import * as SplashScreen from "expo-splash-screen";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Appearance, Easing, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SPLASH_SIZE } from "./brand.ts";
import { EASE } from "./motion.ts";
import { DARK, LIGHT } from "./theme.ts";

// Held until this view has drawn the same frame, so the hand-off doesn't flash.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** The open journal mark's colours, as on the logo page. */
const MARK = {
    light: {
        paper: LIGHT.bg,
        ink: LIGHT.ink,
        soft: "#9aa0ab",
        wash: LIGHT.wash,
        accent: LIGHT.accent,
    },
    dark: { paper: DARK.bg, ink: DARK.ink, soft: "#5d636d", wash: DARK.wash, accent: DARK.accent },
};

const LEFT_PAGE = "M50 28C40 21 24 21 10 25V77C24 73 40 73 50 80Z";
const RIGHT_PAGE = "M50 28C60 21 76 21 90 25V77C76 73 60 73 50 80Z";
/** Where the native splash leaves the pages: a few degrees short of flat. */
const CLOSED = 0.94;
const UNIT = SPLASH_SIZE / 100;

type Line = { x1: number; x2: number; y: number; width: number; at: number; lit?: boolean };

// In reading order, with the time each starts drawing.
const LEFT_LINES: Line[] = [
    { x1: 19, x2: 41, y: 38, width: 4, at: 80 },
    { x1: 19, x2: 41, y: 48, width: 4, at: 150 },
    { x1: 19, x2: 35, y: 58, width: 4, at: 220 },
];
const RIGHT_LINES: Line[] = [
    { x1: 59, x2: 81, y: 37, width: 4, at: 290 },
    { x1: 59, x2: 81, y: 48, width: 4.5, at: 360, lit: true },
    { x1: 59, x2: 75, y: 59, width: 4, at: 430 },
];
const OPEN_MS = 420;
const LINE_MS = 170;
const WASH = { at: 400, ms: 240 };
/** When the drawing is done and the mark may fade, if the app is ready. */
const DRAWN_MS = 660;
const FADE_MS = 260;

/**
 * The launch splash. It starts on the native splash's frame, opens the pages, draws the lines in
 * reading order and lights one, then fades once the first screen is ready. With Reduce Motion on,
 * the lines fade in and the mark fades out, with no movement.
 */
export function Splash({ ready }: { ready: boolean }) {
    const [colors] = useState(
        () => MARK[Appearance.getColorScheme() === "dark" ? "dark" : "light"],
    );
    const [done, setDone] = useState(false);
    const [drawn, setDrawn] = useState(false);
    const started = useRef(false);
    const reduced = useRef(false);
    const [{ open, marks, wash, fade, size, lines }] = useState(() => ({
        open: new Animated.Value(CLOSED),
        marks: new Animated.Value(1),
        wash: new Animated.Value(0),
        fade: new Animated.Value(1),
        size: new Animated.Value(1),
        lines: [...LEFT_LINES, ...RIGHT_LINES].map(() => new Animated.Value(0)),
    }));

    const start = () => {
        if (started.current) return;
        started.current = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .catch(() => false)
            .then((reduce) => {
                requestAnimationFrame(() => {
                    SplashScreen.hide();
                    const all = [...LEFT_LINES, ...RIGHT_LINES];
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
        const out = { toValue: 0, duration: FADE_MS, easing: EASE, useNativeDriver: true };
        Animated.parallel([
            Animated.timing(fade, out),
            ...(reduced.current ? [] : [Animated.timing(size, { ...out, toValue: 0.97 })]),
        ]).start(() => setDone(true));
    }, [ready, drawn, fade, size]);

    if (done) return null;

    const page = (d: string, own: Line[], offset: number, extra?: ReactNode) => (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: open }] }]}>
            <Svg width={SPLASH_SIZE} height={SPLASH_SIZE} viewBox="0 0 100 100">
                <Path
                    d={d}
                    fill={colors.paper}
                    stroke={colors.ink}
                    strokeWidth={5}
                    strokeLinejoin="round"
                />
            </Svg>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: marks }]}>
                {extra}
                {own.map((line, i) => (
                    <DrawnLine
                        key={line.y}
                        line={line}
                        progress={lines[offset + i]!}
                        color={line.lit ? colors.accent : colors.soft}
                        cover={colors.paper}
                    />
                ))}
            </Animated.View>
        </Animated.View>
    );

    return (
        <Animated.View
            pointerEvents="none"
            onLayout={start}
            style={[styles.fill, { backgroundColor: colors.paper, opacity: fade }]}
        >
            <Animated.View style={[styles.mark, { transform: [{ scale: size }] }]}>
                {page(LEFT_PAGE, LEFT_LINES, 0)}
                {page(
                    RIGHT_PAGE,
                    RIGHT_LINES,
                    LEFT_LINES.length,
                    <Animated.View
                        style={[
                            styles.wash,
                            { backgroundColor: colors.wash, transform: [{ scaleX: wash }] },
                        ]}
                    />,
                )}
            </Animated.View>
        </Animated.View>
    );
}

/** A round-capped line revealed left to right by sliding a paper-coloured cover off it. */
function DrawnLine(props: { line: Line; progress: Animated.Value; color: string; cover: string }) {
    const { x1, x2, y, width } = props.line;
    const length = (x2 - x1 + width) * UNIT;
    const shift = props.progress.interpolate({ inputRange: [0, 1], outputRange: [0, length + 2] });
    return (
        <View
            style={{
                position: "absolute",
                left: (x1 - width / 2) * UNIT,
                top: (y - width / 2) * UNIT,
                width: length,
                height: width * UNIT,
                overflow: "hidden",
            }}
        >
            <View
                style={{
                    flex: 1,
                    borderRadius: (width * UNIT) / 2,
                    backgroundColor: props.color,
                }}
            />
            <Animated.View
                style={[
                    styles.cover,
                    { backgroundColor: props.cover, transform: [{ translateX: shift }] },
                ]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    fill: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
    mark: { width: SPLASH_SIZE, height: SPLASH_SIZE },
    wash: {
        position: "absolute",
        left: 56 * UNIT,
        top: 42 * UNIT,
        width: 28 * UNIT,
        height: 12 * UNIT,
        borderRadius: 1.5 * UNIT,
        transformOrigin: "0% 50%",
    },
    cover: { position: "absolute", top: -1, bottom: -1, left: -1, right: -1 },
});
