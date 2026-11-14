import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "./fonts.ts";
import { Label } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * A small-capital label over a group of rows, with an optional link on the right: "Reading
 * font", "Under 15 minutes · See all". Unlike `SectionHead` it has no rule under it.
 */
export function SectionLabel({
    title,
    link,
    onLink,
    style,
}: {
    title: string;
    link?: string;
    onLink?: () => void;
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    return (
        <View style={[styles.head, style]}>
            <Label style={styles.title}>{title}</Label>
            {link !== undefined ? (
                <Pressable accessibilityRole="button" hitSlop={10} onPress={onLink}>
                    <Text style={[styles.link, { color: palette.accent }]}>{link}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    head: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 12,
        marginTop: 26,
        marginHorizontal: 22,
        marginBottom: 8,
    },
    title: { flexShrink: 1 },
    link: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
});
