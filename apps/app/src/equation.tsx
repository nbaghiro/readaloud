import { displayFit } from "@readaloud/core/tex-display";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { MathText } from "./math-text.tsx";
import { SideScroll } from "./side-scroll.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * A displayed equation: centred, with its number on the right. It's read in words, and while it's
 * read the whole equation sits on the wash. One a little wider than the page is set smaller to
 * fit; a much wider one keeps its size and scrolls sideways, faded at the edge that hides more.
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
    const key = `${size}|${tex}`;
    const [frame, setFrame] = useState(0);
    // The width at full size, measured before any scaling so fitting can't feed back into it.
    const [natural, setNatural] = useState<{ key: string; width: number } | null>(null);
    const fit = displayFit(natural?.key === key ? natural.width : 0, frame);
    const mathSize = size * 1.04 * fit.scale;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityHint="Plays from this equation"
            onPress={onPress}
            onLongPress={onLongPress}
            style={[styles.row, current && { backgroundColor: palette.wash }]}
        >
            <View style={styles.side} />
            <SideScroll
                background={current ? palette.wash : palette.bg}
                style={styles.middle}
                contentContainerStyle={styles.scroll}
                onWidths={(visible, content) => {
                    setFrame(visible);
                    if (fit.scale === 1 && content > 0) setNatural({ key, width: content });
                }}
            >
                <Text style={{ fontSize: mathSize, lineHeight: size * 1.5, color: palette.ink }}>
                    <MathText tex={tex} size={mathSize} />
                </Text>
            </SideScroll>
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
    middle: { flex: 1 },
    scroll: { flexGrow: 1, justifyContent: "center" },
    number: { alignItems: "flex-end" },
    numberText: { fontFamily: FONT.serif, fontSize: 15 },
});
