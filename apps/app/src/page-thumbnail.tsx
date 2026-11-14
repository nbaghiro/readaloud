import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { LIGHT } from "./theme.ts";
import { DURATION, EASE, useDuration } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

/**
 * A drawn page: a title block on page 1, two columns of lines, an optional figure, and an ink blue
 * band at the current line. It stands in for the real page until page geometry exists.
 */
export function PageThumbnail({
    width,
    height,
    first = true,
    figure = false,
    band,
}: {
    width: number;
    height: number;
    first?: boolean;
    figure?: boolean;
    /** Top of the band as a percentage of the page height, or undefined for no band. */
    band?: number;
}) {
    const palette = usePalette();
    const ink = palette.ink;
    const lineOpacity = palette === LIGHT ? 0.22 : 0.2;
    const pct = (value: number, of: number) => (value / 100) * of;
    const columnTop = first ? 34 : 8;
    const columns = [9, 52].map((left) => ({ left, top: columnTop, bottom: 93, width: 39 }));
    const lines: { x: number; y: number; w: number }[] = [];
    const stripe = (left: number, width: number, top: number, bottom: number) => {
        for (let y = pct(top, height); y + 1.4 <= pct(bottom, height); y += 4.4)
            lines.push({ x: pct(left, width), y, w: pct(width, width) });
    };
    if (first) stripe(16, 68, 19, 30);
    for (const column of columns) stripe(column.left, column.width, column.top, column.bottom);
    return (
        <View
            style={[
                styles.page,
                { width, height, backgroundColor: palette.raised, borderColor: palette.line2 },
            ]}
        >
            <Svg width={width} height={height}>
                {first ? (
                    <>
                        <Rect
                            x={pct(14, width)}
                            y={pct(7, height)}
                            width={pct(72, width)}
                            height={pct(4, height)}
                            fill={ink}
                            opacity={lineOpacity}
                        />
                        <Rect
                            x={pct(30, width)}
                            y={pct(13, height)}
                            width={pct(40, width)}
                            height={pct(2, height)}
                            fill={ink}
                            opacity={lineOpacity}
                        />
                    </>
                ) : null}
                {lines.map((line) => (
                    <Rect
                        key={`${line.x}:${line.y}`}
                        x={line.x}
                        y={line.y}
                        width={line.w}
                        height={1.4}
                        fill={ink}
                        opacity={lineOpacity}
                    />
                ))}
                {figure ? (
                    <Rect
                        x={pct(51, width)}
                        y={pct(56, height)}
                        width={pct(41, width)}
                        height={pct(18, height)}
                        fill={palette.raised}
                        stroke={ink}
                        strokeOpacity={lineOpacity}
                        strokeWidth={1}
                    />
                ) : null}
            </Svg>
            {band !== undefined ? <Band height={height} top={band} /> : null}
        </View>
    );
}

function Band({ height, top }: { height: number; top: number }) {
    const palette = usePalette();
    const duration = useDuration(DURATION.band);
    const [y] = useState(() => new Animated.Value((top / 100) * height));
    useEffect(() => {
        Animated.timing(y, {
            toValue: (top / 100) * height,
            duration,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [top, height, duration, y]);
    return (
        <Animated.View
            style={[
                styles.band,
                {
                    height: height * 0.034,
                    backgroundColor: palette.accent,
                    transform: [{ translateY: y }],
                },
            ]}
        />
    );
}

const styles = StyleSheet.create({
    page: { borderRadius: 2, borderWidth: 1, overflow: "hidden" },
    band: { position: "absolute", top: 0, left: "8%", width: "41%", opacity: 0.55 },
});
