import { useEffect, useState } from "react";
import {
    Animated,
    Pressable,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { FONT } from "./fonts.ts";
import { Icon } from "./icons.tsx";
import { DURATION, EASE, useDuration } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

/**
 * A section head over a 1 pt ink rule, with an optional sans link on the right. Set as drawn in
 * `.scratchpad/index.html`: semibold EB Garamond in sentence case, tracked 6%. The design notes
 * call these small capitals, but the page's `font` shorthand resets the small capitals it asks
 * for, so what was drawn and approved is sentence case. With `onToggle`, tapping the title
 * collapses or opens the section, and a small caret after it turns like a folder's.
 */
export function SectionHead({
    title,
    link,
    onLink,
    collapsed,
    onToggle,
    style,
}: {
    title: string;
    link?: string;
    onLink?: () => void;
    collapsed?: boolean;
    onToggle?: () => void;
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    const heading = (
        <Text accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>
            {title}
        </Text>
    );
    return (
        <View style={[styles.head, { borderBottomColor: palette.rule }, style]}>
            {onToggle !== undefined ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={title}
                    accessibilityHint={collapsed ? "Shows this section." : "Hides this section."}
                    accessibilityState={{ expanded: collapsed !== true }}
                    hitSlop={10}
                    onPress={onToggle}
                    style={({ pressed }) => [styles.toggle, { opacity: pressed ? 0.6 : 1 }]}
                >
                    {heading}
                    <Caret open={collapsed !== true} color={palette.ink3} />
                </Pressable>
            ) : (
                heading
            )}
            {link !== undefined ? (
                <Pressable accessibilityRole="link" hitSlop={10} onPress={onLink}>
                    <Text style={[styles.link, { color: palette.accent }]}>{link}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

function Caret({ open, color }: { open: boolean; color: string }) {
    const duration = useDuration(DURATION.caret);
    const [turn] = useState(() => new Animated.Value(open ? 1 : 0));
    useEffect(() => {
        Animated.timing(turn, {
            toValue: open ? 1 : 0,
            duration,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [open, duration, turn]);
    const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["-90deg", "0deg"] });
    return (
        <Animated.View style={[styles.caret, { transform: [{ rotate }] }]}>
            <Icon name="chevD" color={color} size={14} />
        </Animated.View>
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
    toggle: { flexDirection: "row", alignItems: "center", gap: 5 },
    title: { fontFamily: FONT.serifSemiBold, fontSize: 15, lineHeight: 20, letterSpacing: 0.9 },
    caret: { marginTop: 1 },
    link: { fontFamily: FONT.sansMedium, fontSize: 12 },
});
