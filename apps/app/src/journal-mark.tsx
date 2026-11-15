import { type ReactNode, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { DARK, LIGHT } from "./theme.ts";

/** The open journal mark's colours, as on the logo page. */
export const MARK_COLORS = {
    light: {
        paper: LIGHT.bg,
        ink: LIGHT.ink,
        soft: "#9aa0ab",
        wash: LIGHT.wash,
        accent: LIGHT.accent,
    },
    dark: { paper: DARK.bg, ink: DARK.ink, soft: "#5d636d", wash: DARK.wash, accent: DARK.accent },
};

export type MarkColors = (typeof MARK_COLORS)["light"];

const LEFT_PAGE = "M50 28C40 21 24 21 10 25V77C24 73 40 73 50 80Z";
const RIGHT_PAGE = "M50 28C60 21 76 21 90 25V77C76 73 60 73 50 80Z";

export type MarkLine = {
    x1: number;
    x2: number;
    y: number;
    width: number;
    at: number;
    lit?: boolean;
};

// In reading order, with the time each starts drawing in the splash.
export const LEFT_LINES: MarkLine[] = [
    { x1: 19, x2: 41, y: 38, width: 4, at: 80 },
    { x1: 19, x2: 41, y: 48, width: 4, at: 150 },
    { x1: 19, x2: 35, y: 58, width: 4, at: 220 },
];
export const RIGHT_LINES: MarkLine[] = [
    { x1: 59, x2: 81, y: 37, width: 4, at: 290 },
    { x1: 59, x2: 81, y: 48, width: 4.5, at: 360, lit: true },
    { x1: 59, x2: 75, y: 59, width: 4, at: 430 },
];
export const MARK_LINES = [...LEFT_LINES, ...RIGHT_LINES];

/**
 * How far each part of the drawing has got, from 0 to 1: the pages opening (`open` is their
 * horizontal scale), the lines drawing in, the lit line's wash and the lines' opacity.
 */
export type MarkMotion = {
    open: Animated.Value;
    lines: Animated.Value[];
    wash: Animated.Value;
    marks: Animated.Value;
};

export function markMotion(drawn: boolean, open = 1): MarkMotion {
    const value = drawn ? 1 : 0;
    return {
        open: new Animated.Value(open),
        lines: MARK_LINES.map(() => new Animated.Value(value)),
        wash: new Animated.Value(value),
        marks: new Animated.Value(1),
    };
}

/**
 * The open journal: two pages with three lines each and one line lit. The splash draws it with
 * `motion`; without it the mark is drawn in full.
 */
export function JournalMark({
    size,
    colors,
    motion,
}: {
    size: number;
    colors: MarkColors;
    motion?: MarkMotion;
}) {
    const [still] = useState(() => markMotion(true));
    const { open, lines, wash, marks } = motion ?? still;
    const unit = size / 100;

    const page = (d: string, own: MarkLine[], offset: number, extra?: ReactNode) => (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: open }] }]}>
            <Svg width={size} height={size} viewBox="0 0 100 100">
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
                        unit={unit}
                        progress={lines[offset + i]!}
                        color={line.lit ? colors.accent : colors.soft}
                        cover={colors.paper}
                    />
                ))}
            </Animated.View>
        </Animated.View>
    );

    return (
        <View style={{ width: size, height: size }}>
            {page(LEFT_PAGE, LEFT_LINES, 0)}
            {page(
                RIGHT_PAGE,
                RIGHT_LINES,
                LEFT_LINES.length,
                <Animated.View
                    style={[
                        styles.wash,
                        {
                            left: 56 * unit,
                            top: 42 * unit,
                            width: 28 * unit,
                            height: 12 * unit,
                            borderRadius: 1.5 * unit,
                            backgroundColor: colors.wash,
                            transform: [{ scaleX: wash }],
                        },
                    ]}
                />,
            )}
        </View>
    );
}

/** A round-capped line revealed left to right by sliding a paper-coloured cover off it. */
function DrawnLine(props: {
    line: MarkLine;
    unit: number;
    progress: Animated.Value;
    color: string;
    cover: string;
}) {
    const { x1, x2, y, width } = props.line;
    const unit = props.unit;
    const length = (x2 - x1 + width) * unit;
    const shift = props.progress.interpolate({ inputRange: [0, 1], outputRange: [0, length + 2] });
    return (
        <View
            style={{
                position: "absolute",
                left: (x1 - width / 2) * unit,
                top: (y - width / 2) * unit,
                width: length,
                height: width * unit,
                overflow: "hidden",
            }}
        >
            <View
                style={{ flex: 1, borderRadius: (width * unit) / 2, backgroundColor: props.color }}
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
    wash: { position: "absolute", transformOrigin: "0% 50%" },
    cover: { position: "absolute", top: -1, bottom: -1, left: -1, right: -1 },
});
