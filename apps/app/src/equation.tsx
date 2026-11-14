import { isSimpleTex } from "@readaloud/core/tex-display";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { MathText } from "./math-text.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * A displayed equation: centred, with its number on the right. It's read in words, and while it's
 * read the whole equation sits on the wash. A long one scrolls sideways instead of wrapping.
 */
export function Equation({
    tex,
    number,
    size,
    current,
    onPress,
    onLongPress,
}: {
    tex: string;
    number: string | null;
    size: number;
    current: boolean;
    onPress: () => void;
    onLongPress: () => void;
}) {
    const palette = usePalette();
    const math = (
        <Text style={{ fontSize: size * 1.04, lineHeight: size * 1.5, color: palette.ink }}>
            <MathText tex={tex} size={size * 1.04} />
        </Text>
    );
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityHint="Plays from this equation"
            onPress={onPress}
            onLongPress={onLongPress}
            style={[styles.row, current && { backgroundColor: palette.wash }]}
        >
            <View style={styles.side} />
            {isSimpleTex(tex) && tex.length < 60 ? (
                <View style={styles.middle}>{math}</View>
            ) : (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.scrollFrame}
                    contentContainerStyle={styles.scroll}
                >
                    {math}
                </ScrollView>
            )}
            <View style={[styles.side, styles.number]}>
                {number !== null ? (
                    <Text style={[styles.numberText, { color: palette.ink2 }]}>{number}</Text>
                ) : null}
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2, marginBottom: 8 },
    side: { width: 34 },
    middle: { flex: 1, alignItems: "center" },
    scrollFrame: { flex: 1 },
    scroll: { flexGrow: 1, justifyContent: "center" },
    number: { alignItems: "flex-end" },
    numberText: { fontFamily: FONT.serif, fontSize: 15 },
});
