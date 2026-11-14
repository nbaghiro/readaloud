import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * The inside of a native form sheet: a 22 pt EB Garamond title, an optional note under it, then
 * the content. The grabber and corners come from the sheet itself (`src/root.tsx`).
 */
export function SheetPage({
    title,
    subtitle,
    children,
    scroll = false,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    scroll?: boolean;
}) {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const body = (
        <>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>
                {title}
            </Text>
            {subtitle !== undefined ? (
                <Text style={[styles.subtitle, { color: palette.ink3 }]}>{subtitle}</Text>
            ) : null}
            {children}
        </>
    );
    const frame = [
        styles.page,
        { backgroundColor: palette.surface, paddingBottom: Math.max(insets.bottom, 16) + 16 },
    ];
    if (scroll) return <ScrollView contentContainerStyle={frame}>{body}</ScrollView>;
    return <View style={frame}>{body}</View>;
}

const styles = StyleSheet.create({
    page: { paddingTop: 24, paddingHorizontal: 22 },
    title: { fontFamily: FONT.serifMedium, fontSize: 22, lineHeight: 26, marginBottom: 4 },
    subtitle: { fontFamily: FONT.sans, fontSize: 13, lineHeight: 18 },
});
