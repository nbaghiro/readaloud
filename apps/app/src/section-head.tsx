import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * A section head over a 1 pt ink rule, with an optional sans link on the right. Set as drawn in
 * `.scratchpad/index.html`: semibold EB Garamond in sentence case, tracked 6%. The design notes
 * call these small capitals, but the page's `font` shorthand resets the small capitals it asks
 * for, so what was drawn and approved is sentence case.
 */
export function SectionHead({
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
        <View style={[styles.head, { borderBottomColor: palette.rule }, style]}>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>
                {title}
            </Text>
            {link !== undefined ? (
                <Pressable accessibilityRole="link" hitSlop={10} onPress={onLink}>
                    <Text style={[styles.link, { color: palette.accent }]}>{link}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    head: {
        marginTop: 22,
        marginHorizontal: 22,
        marginBottom: 8,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        borderBottomWidth: 1,
        paddingBottom: 4,
    },
    title: { fontFamily: FONT.serifSemiBold, fontSize: 15, lineHeight: 20, letterSpacing: 0.9 },
    link: { fontFamily: FONT.sansMedium, fontSize: 12 },
});
