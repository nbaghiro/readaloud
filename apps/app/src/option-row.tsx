import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * A settings-style row: an optional leading icon or mark, a title with a note under it, and
 * whatever sits on the right (a toggle, a radio, a value, a chevron). Rows after the first get a
 * hairline above.
 */
export function OptionRow({
    title,
    note,
    icon,
    leading,
    trailing,
    chevron = false,
    first = false,
    dim = false,
    onPress,
    style,
}: {
    title: string;
    note?: string;
    icon?: IconName;
    leading?: ReactNode;
    trailing?: ReactNode;
    chevron?: boolean;
    first?: boolean;
    dim?: boolean;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    const body = (
        <>
            {icon !== undefined ? <Icon name={icon} color={palette.ink} /> : null}
            {leading}
            <View style={styles.text}>
                <Text style={[styles.title, { color: dim ? palette.ink3 : palette.ink }]}>
                    {title}
                </Text>
                {note !== undefined ? (
                    <Text style={[styles.note, { color: palette.ink3 }]}>{note}</Text>
                ) : null}
            </View>
            {trailing}
            {chevron ? <Icon name="chevR" color={palette.ink3} size={ICON_SIZE.small} /> : null}
        </>
    );
    const frame = [
        styles.row,
        !first && { borderTopWidth: 1, borderTopColor: palette.line },
        style,
    ];
    if (onPress === undefined) return <View style={frame}>{body}</View>;
    return (
        <Pressable
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed }) => [frame, { opacity: pressed ? 0.6 : 1 }]}
        >
            {body}
        </Pressable>
    );
}

/** The 22 pt side margins every group of rows sits in. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
    return <View style={[styles.group, style]}>{children}</View>;
}

const styles = StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
    text: { flex: 1, minWidth: 0 },
    title: { fontFamily: FONT.sansMedium, fontSize: 15 },
    note: { fontFamily: FONT.sans, fontSize: 12.5, marginTop: 1, lineHeight: 17 },
    group: { paddingHorizontal: 22 },
});
