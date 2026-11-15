import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { DURATION, EASE, useDuration } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

/** "IV" for 4, up to twelve folders; after that the plain number. */
export function roman(n: number): string {
    return ROMAN[n - 1] ?? String(n);
}

/**
 * A folder: caret, roman numeral, name, a dotted leader and the count. A folder just made
 * (`arriving`) fades in under a brief wash.
 */
export function FolderRow({
    index,
    name,
    count,
    open,
    arriving = false,
    onPress,
    onLongPress,
}: {
    index: number;
    name: string;
    count: number;
    open: boolean;
    arriving?: boolean;
    onPress: () => void;
    onLongPress?: () => void;
}) {
    const palette = usePalette();
    const duration = useDuration(DURATION.caret);
    const arrival = useDuration(DURATION.arrive);
    const [turn] = useState(() => new Animated.Value(open ? 1 : 0));
    const [shown] = useState(() => new Animated.Value(arriving ? 0 : 1));
    useEffect(() => {
        Animated.timing(shown, {
            toValue: 1,
            duration: arrival,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [shown, arrival]);
    useEffect(() => {
        Animated.timing(turn, {
            toValue: open ? 1 : 0,
            duration,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [open, duration, turn]);
    const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] });
    const rise = shown.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] });
    const wash = shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
    return (
        <Animated.View style={{ opacity: shown, transform: [{ translateY: rise }] }}>
            <Animated.View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { backgroundColor: palette.wash, opacity: wash }]}
            />
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`${name}, ${count}`}
                onPress={onPress}
                onLongPress={onLongPress}
                style={[styles.lead, { borderBottomColor: palette.line }]}
            >
                <Animated.Text
                    style={[styles.caret, { color: palette.accent, transform: [{ rotate }] }]}
                >
                    ▸
                </Animated.Text>
                <Text style={[styles.numeral, { color: palette.accent }]}>{roman(index)}.</Text>
                <Text numberOfLines={1} style={[styles.name, { color: palette.ink }]}>
                    {name}
                </Text>
                <View style={styles.leader}>
                    <Svg width="100%" height={3}>
                        <Line
                            x1={1}
                            y1={1.5}
                            x2="100%"
                            y2={1.5}
                            stroke={palette.ink3}
                            strokeWidth={1.5}
                            strokeLinecap="round"
                            strokeDasharray="0.01 3.5"
                        />
                    </Svg>
                </View>
                <Text style={[styles.count, { color: palette.ink2 }]}>{count}</Text>
            </Pressable>
        </Animated.View>
    );
}

/** A paper inside an open folder: indented, in italic, with its minutes. */
export function FolderPaperRow({
    title,
    folio,
    current = false,
    onPress,
}: {
    title: string;
    folio: string;
    current?: boolean;
    onPress?: () => void;
}) {
    const palette = usePalette();
    return (
        <Pressable
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed }) => [
                styles.sub,
                { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
            ]}
        >
            <Text
                numberOfLines={1}
                style={[styles.subTitle, { color: current ? palette.accent : palette.ink2 }]}
            >
                {title}
            </Text>
            <Text style={[styles.subFolio, { color: palette.ink3 }]}>{folio}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    lead: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 6,
        paddingVertical: 10,
        borderBottomWidth: 1,
    },
    caret: { width: 16, fontFamily: FONT.sans, fontSize: 12, textAlign: "center" },
    numeral: { width: 30, fontFamily: FONT.serifMedium, fontSize: 15 },
    name: { flexShrink: 1, fontFamily: FONT.serifMedium, fontSize: 17 },
    leader: {
        flex: 1,
        minWidth: 12,
        opacity: 0.6,
        alignSelf: "flex-end",
        marginBottom: 5,
    },
    count: { fontFamily: FONT.sansMedium, fontSize: 13, fontVariant: ["tabular-nums"] },
    sub: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 10,
        paddingVertical: 6,
        paddingLeft: 52,
        borderBottomWidth: 1,
    },
    subTitle: { flex: 1, minWidth: 0, ...SERIF_ITALIC, fontSize: 15 },
    subFolio: { fontFamily: FONT.sansMedium, fontSize: 12.5, fontVariant: ["tabular-nums"] },
});
