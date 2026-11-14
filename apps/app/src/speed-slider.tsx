import { useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";
import { usePalette } from "./use-palette.ts";

export const SPEED_MIN = 0.5;
export const SPEED_MAX = 4;
export const SPEED_STEP = 0.05;

/** A speed rounded to the 0.05 grid and kept within `min` and `max`. */
export function snapSpeed(speed: number, max: number = SPEED_MAX, min: number = SPEED_MIN): number {
    const snapped = Math.round(speed / SPEED_STEP) * SPEED_STEP;
    return Math.min(max, Math.max(min, Number(snapped.toFixed(2))));
}

/** The speed sheet's slider, 0.5x to 4x in 0.05 steps. `max` caps it below 4x on a free plan. */
export function SpeedSlider({
    value,
    onChange,
    max = SPEED_MAX,
}: {
    value: number;
    onChange: (speed: number) => void;
    max?: number;
}) {
    const palette = usePalette();
    const [width, setWidth] = useState(0);
    const fromX = (x: number) => {
        const share = Math.min(1, Math.max(0, x / Math.max(1, width)));
        return snapSpeed(SPEED_MIN + share * (SPEED_MAX - SPEED_MIN), max);
    };
    const touch = {
        onStartShouldSetResponder: () => true,
        onMoveShouldSetResponder: () => true,
        onResponderTerminationRequest: () => false,
        onResponderGrant: (event: GestureResponderEvent) =>
            onChange(fromX(event.nativeEvent.locationX)),
        onResponderMove: (event: GestureResponderEvent) =>
            onChange(fromX(event.nativeEvent.locationX)),
    };
    const share = (value - SPEED_MIN) / (SPEED_MAX - SPEED_MIN);
    return (
        <View
            style={styles.hit}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            accessibilityRole="adjustable"
            accessibilityLabel="Speed"
            accessibilityValue={{ text: `${value.toFixed(2)} times` }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(event) =>
                onChange(
                    snapSpeed(
                        value + (event.nativeEvent.actionName === "increment" ? 0.25 : -0.25),
                        max,
                    ),
                )
            }
            {...touch}
        >
            <View pointerEvents="none" style={[styles.track, { backgroundColor: palette.line2 }]}>
                <View
                    style={[styles.fill, { width: share * width, backgroundColor: palette.accent }]}
                />
            </View>
            <View
                pointerEvents="none"
                style={[
                    styles.thumb,
                    {
                        left: share * width - 12,
                        backgroundColor: palette.raised,
                        borderColor: palette.line2,
                    },
                ]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    hit: { height: 36, justifyContent: "center", marginHorizontal: 12 },
    track: { height: 3, borderRadius: 2, overflow: "hidden" },
    fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
    thumb: {
        position: "absolute",
        top: 6,
        width: 24,
        height: 24,
        borderRadius: 999,
        borderWidth: 1,
        shadowColor: "#000000",
        shadowOpacity: 0.15,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 2 },
    },
});
