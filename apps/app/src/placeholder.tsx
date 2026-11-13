import { StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/** Stands in for a screen until its builder replaces it. Removed once every screen exists. */
export function Placeholder({ title }: { title: string }) {
    const palette = usePalette();
    return (
        <View style={[styles.page, { backgroundColor: palette.bg }]}>
            <View style={[styles.mast, { borderBottomColor: palette.rule }]}>
                <Text style={[styles.title, { color: palette.ink }]}>{title}</Text>
                <Text style={[styles.label, { color: palette.ink3 }]}>not built yet</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 },
    mast: { alignItems: "center", borderBottomWidth: 3, paddingBottom: 10 },
    title: { fontFamily: FONT.serifMedium, fontSize: 30, lineHeight: 32, textAlign: "center" },
    label: {
        fontFamily: FONT.serifMedium,
        fontSize: 13,
        marginTop: 6,
        letterSpacing: 0.9,
        fontVariant: ["small-caps"],
    },
});
