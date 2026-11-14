import type { ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * The bar under the status bar: buttons either side and an optional centred title. `left` and
 * `right` hold `IconButton`s; an empty side keeps its width so the title stays centred.
 */
export function TopBar({
    left,
    right,
    title,
    subtitle,
    center,
    style,
}: {
    left?: ReactNode;
    right?: ReactNode;
    title?: string;
    subtitle?: string;
    center?: ReactNode;
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    return (
        <View style={[styles.bar, style]}>
            <View style={[styles.side, styles.left]}>{left}</View>
            <View style={styles.center}>
                {center}
                {title !== undefined ? (
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.3}
                        style={[styles.title, { color: palette.ink }]}
                    >
                        {title}
                    </Text>
                ) : null}
                {subtitle !== undefined ? (
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.3}
                        style={[styles.subtitle, { color: palette.ink3 }]}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            <View style={[styles.side, styles.right]}>{right}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingTop: 4,
        paddingBottom: 8,
        paddingHorizontal: 12,
        minHeight: 50,
    },
    side: { minWidth: 40, flexDirection: "row", alignItems: "center" },
    left: { justifyContent: "flex-start" },
    right: { justifyContent: "flex-end" },
    center: { flex: 1, minWidth: 0, alignItems: "center" },
    title: { fontFamily: FONT.serifMedium, fontSize: 15 },
    subtitle: { fontFamily: FONT.sans, fontSize: 11.5 },
});
