import { useState } from "react";
import {
    StyleSheet,
    TextInput,
    View,
    type StyleProp,
    type TextInputProps,
    type ViewStyle,
} from "react-native";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

/** A 48 pt text field with a 1.5 pt border that turns ink blue while focused. */
export function Field({
    icon,
    style,
    ...input
}: TextInputProps & { icon?: IconName; style?: StyleProp<ViewStyle> }) {
    const palette = usePalette();
    const [focused, setFocused] = useState(false);
    return (
        <View
            style={[
                styles.field,
                { backgroundColor: palette.surface },
                { borderColor: focused ? palette.accent : palette.line2 },
                style,
            ]}
        >
            {icon !== undefined ? (
                <Icon name={icon} color={palette.ink3} size={ICON_SIZE.small} />
            ) : null}
            <TextInput
                placeholderTextColor={palette.ink3}
                selectionColor={palette.accent}
                {...input}
                onFocus={(event) => {
                    setFocused(true);
                    input.onFocus?.(event);
                }}
                onBlur={(event) => {
                    setFocused(false);
                    input.onBlur?.(event);
                }}
                style={[styles.input, { color: palette.ink }]}
            />
        </View>
    );
}

/** The search well on Discover: `sunk`, no border. */
export function SearchField({
    style,
    ...input
}: TextInputProps & { style?: StyleProp<ViewStyle> }) {
    const palette = usePalette();
    return (
        <View style={[styles.search, { backgroundColor: palette.sunk }, style]}>
            <Icon name="search" color={palette.ink3} size={ICON_SIZE.small} />
            <TextInput
                placeholderTextColor={palette.ink3}
                selectionColor={palette.accent}
                returnKeyType="search"
                {...input}
                style={[styles.searchInput, { color: palette.ink }]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    field: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        height: 48,
        paddingHorizontal: 14,
        borderRadius: 4,
        borderWidth: 1.5,
        marginHorizontal: 22,
    },
    input: { flex: 1, minWidth: 0, fontFamily: FONT.sans, fontSize: 13.5, height: "100%" },
    search: {
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        height: 40,
        paddingHorizontal: 12,
        borderRadius: 4,
        marginTop: 10,
        marginHorizontal: 22,
    },
    searchInput: { flex: 1, minWidth: 0, fontFamily: FONT.sans, fontSize: 15, height: "100%" },
});
