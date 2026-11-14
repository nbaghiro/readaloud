import { useState } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * The player's scrubber: a 3 pt track with ticks at section starts, a round knob, and the elapsed
 * time, current section and time left under it. Dragging previews; `onSeek` fires on release.
 */
export function Scrubber({
    fraction,
    ticks,
    elapsed,
    middle,
    remaining,
    onSeek,
}: {
    fraction: number;
    /** Section starts as fractions, 0 to 1. */
    ticks: readonly number[];
    elapsed: string;
    middle: string;
    remaining: string;
    onSeek: (fraction: number) => void;
}) {
    const palette = usePalette();
    const [width, setWidth] = useState(0);
    const [dragging, setDragging] = useState<number | null>(null);
    const at = (x: number) => Math.min(1, Math.max(0, x / Math.max(1, width)));
    const touch = {
        onStartShouldSetResponder: () => true,
        onMoveShouldSetResponder: () => true,
        onResponderGrant: (event: GestureResponderEvent) =>
            setDragging(at(event.nativeEvent.locationX)),
        onResponderMove: (event: GestureResponderEvent) =>
            setDragging(at(event.nativeEvent.locationX)),
        onResponderRelease: (event: GestureResponderEvent) => {
            setDragging(null);
            onSeek(at(event.nativeEvent.locationX));
        },
        onResponderTerminate: () => setDragging(null),
    };
    const shown = dragging ?? Math.min(1, Math.max(0, fraction));
    return (
        <View>
            <View
                style={styles.hit}
                onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
                accessibilityRole="adjustable"
                accessibilityLabel="Position"
                accessibilityValue={{ text: `${elapsed} of ${remaining}` }}
                {...touch}
            >
                <View
                    pointerEvents="none"
                    style={[styles.track, { backgroundColor: palette.line }]}
                >
                    <View
                        style={[
                            styles.fill,
                            { width: shown * width, backgroundColor: palette.accent },
                        ]}
                    />
                    {ticks.map((tick) => (
                        <View
                            key={tick}
                            style={[
                                styles.tick,
                                { left: tick * width, backgroundColor: palette.bg },
                            ]}
                        />
                    ))}
                </View>
                <View
                    pointerEvents="none"
                    style={[
                        styles.knob,
                        { left: shown * width - 6, backgroundColor: palette.accent },
                    ]}
                />
            </View>
            <View style={styles.times}>
                <Text testID="elapsed" style={[styles.time, { color: palette.ink3 }]}>
                    {elapsed}
                </Text>
                <Text
                    numberOfLines={1}
                    style={[styles.time, styles.middle, { color: palette.ink3 }]}
                >
                    {middle}
                </Text>
                <Text style={[styles.time, { color: palette.ink3 }]}>{remaining}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    hit: { height: 24, justifyContent: "center" },
    track: { height: 3, borderRadius: 2, overflow: "hidden" },
    fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
    tick: { position: "absolute", top: -3, width: 2, height: 9 },
    knob: { position: "absolute", width: 12, height: 12, borderRadius: 999, top: 6 },
    times: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 2 },
    time: { fontFamily: FONT.sans, fontSize: 11.5, fontVariant: ["tabular-nums"] },
    middle: { flexShrink: 1, textAlign: "center" },
});
