import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { CHROME_SCALE } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/** An outlined chip with a 3 pt radius. Selected, it fills with ink blue. */
export function Chip({
    label,
    selected = false,
    onPress,
    icon,
    size = "regular",
    style,
}: {
    label: string;
    selected?: boolean;
    onPress?: () => void;
    icon?: IconName;
    size?: "regular" | "large";
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    const color = selected ? palette.onAccent : palette.ink;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            // Drawn 32 (or 40) pt tall; the touch target reaches 44.
            hitSlop={{ top: size === "large" ? 2 : 6, bottom: size === "large" ? 2 : 6 }}
            onPress={onPress}
            style={({ pressed }) => [
                styles.chip,
                size === "large" && styles.large,
                {
                    borderColor: selected ? palette.fill : palette.line2,
                    backgroundColor: selected ? palette.fill : "transparent",
                    opacity: pressed ? 0.7 : 1,
                },
                style,
            ]}
        >
            {icon !== undefined ? <Icon name={icon} color={color} size={ICON_SIZE.small} /> : null}
            <Text
                maxFontSizeMultiplier={CHROME_SCALE}
                numberOfLines={1}
                style={[styles.label, size === "large" && styles.largeLabel, { color }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    chip: {
        height: 32,
        paddingHorizontal: 12,
        borderRadius: 3,
        borderWidth: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        alignSelf: "flex-start",
    },
    large: { height: 40, paddingHorizontal: 14 },
    label: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
    largeLabel: { fontSize: 14.5 },
});
