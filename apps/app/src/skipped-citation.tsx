import { StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * A citation the voice skips, set as the design's `.j-ct`: small sans, struck through, raised
 * 0.35em off the line. It's an inline view, so it stays on one line and can be lifted, which a
 * nested Text can't be. `size` is the font size of the text around it.
 */
export function SkippedCitation({ text, size }: { text: string; size: number }) {
    const palette = usePalette();
    const small = size * 0.58;
    // An inline view sits on the baseline by its bottom edge, which already lifts the text by its
    // descent (about a quarter of its size); the transform adds the rest of the 0.35em.
    const lift = size * 0.35 - small * 0.25;
    return (
        <View style={{ transform: [{ translateY: -lift }] }}>
            <Text
                style={[
                    styles.text,
                    { fontSize: small, lineHeight: small * 1.2, color: palette.skip },
                ]}
            >
                {text}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    text: { fontFamily: FONT.sansMedium, textDecorationLine: "line-through" },
});
