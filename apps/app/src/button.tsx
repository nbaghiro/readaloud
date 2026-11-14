import type { ReactNode } from "react";
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

/** 50 pt tall with a 4 pt radius. Primary fills with ink blue, secondary uses `sunk`. */
export function Button({
    label,
    onPress,
    kind = "primary",
    icon,
    busy = false,
    disabled = false,
    style,
}: {
    label: string;
    onPress: () => void;
    kind?: "primary" | "secondary" | "ghost";
    icon?: IconName;
    busy?: boolean;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    const colors = {
        primary: { bg: palette.fill, pressed: palette.fillHi, text: palette.onAccent },
        secondary: { bg: palette.sunk, pressed: palette.line, text: palette.ink },
        ghost: { bg: "transparent", pressed: palette.sunk, text: palette.accent },
    }[kind];
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: disabled || busy, busy }}
            disabled={disabled || busy}
            onPress={onPress}
            style={({ pressed }) => [
                styles.button,
                kind === "ghost" && styles.ghost,
                {
                    backgroundColor: pressed ? colors.pressed : colors.bg,
                    opacity: disabled ? 0.45 : 1,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                },
                style,
            ]}
        >
            {busy ? <ActivityIndicator color={colors.text} /> : null}
            {!busy && icon !== undefined ? (
                <Icon name={icon} color={colors.text} size={ICON_SIZE.small} />
            ) : null}
            <Text
                maxFontSizeMultiplier={LABEL_SCALE}
                style={[styles.label, { color: colors.text }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

/** A 40 pt square icon button, as in the top bar and the dock. */
export function IconButton({
    icon,
    label,
    onPress,
    color,
    size = ICON_SIZE.regular,
    disabled = false,
    style,
    children,
}: {
    icon?: IconName;
    label: string;
    onPress: () => void;
    color?: string;
    size?: number;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
    children?: ReactNode;
}) {
    const palette = usePalette();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={disabled}
            hitSlop={4}
            onPress={onPress}
            style={({ pressed }) => [
                styles.icon,
                { backgroundColor: pressed ? palette.sunk : "transparent" },
                { opacity: disabled ? 0.4 : 1 },
                style,
            ]}
        >
            {icon !== undefined ? (
                <Icon name={icon} color={color ?? palette.ink} size={size} />
            ) : null}
            {children}
        </Pressable>
    );
}

/** The round play button: 60 pt in the dock, 66 in the player, 36 in the mini player. */
export function PlayButton({
    playing,
    onPress,
    size = 60,
}: {
    playing: boolean;
    onPress: () => void;
    size?: number;
}) {
    const palette = usePalette();
    const glyph = size >= 50 ? 26 : ICON_SIZE.small;
    // Smaller buttons keep their drawn size and reach 44 pt to the touch.
    const slop = Math.max(0, Math.ceil((44 - size) / 2));
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? "Pause" : "Play"}
            hitSlop={slop}
            onPress={onPress}
            style={({ pressed }) => [
                styles.play,
                {
                    width: size,
                    height: size,
                    backgroundColor: pressed ? palette.fillHi : palette.fill,
                    transform: [{ scale: pressed ? 0.95 : 1 }],
                },
            ]}
        >
            <Icon name={playing ? "pause" : "play"} color={palette.onAccent} size={glyph} />
        </Pressable>
    );
}

/** Labels grow with the text size up to this much, and wrap inside a button that grows with them. */
const LABEL_SCALE = 2;

const styles = StyleSheet.create({
    button: {
        minHeight: 50,
        paddingVertical: 10,
        paddingHorizontal: 22,
        borderRadius: 4,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        alignSelf: "stretch",
    },
    ghost: { minHeight: 44, paddingVertical: 8 },
    label: { fontFamily: FONT.sansSemiBold, fontSize: 16, textAlign: "center", flexShrink: 1 },
    icon: {
        width: 40,
        height: 40,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    play: { borderRadius: 999, alignItems: "center", justifyContent: "center" },
});
