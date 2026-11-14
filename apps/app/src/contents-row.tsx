import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * A row of the reading list, set like a table of contents: a number, the title in two lines at
 * most, an italic byline (or the current paper's state in ink blue), and minutes as a folio.
 */
export function ContentsRow({
    number,
    title,
    byline,
    folio,
    current = false,
    onPress,
}: {
    number: number;
    title: string;
    byline: string;
    folio: string;
    current?: boolean;
    onPress?: () => void;
}) {
    const palette = usePalette();
    const mark = current ? palette.accent : palette.ink3;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${byline}. ${folio}`}
            onPress={onPress}
            style={({ pressed }) => [
                styles.row,
                { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
            ]}
        >
            <Text style={[styles.number, { color: mark }]}>{number}.</Text>
            <View style={styles.text}>
                <Text numberOfLines={2} style={[styles.title, { color: palette.ink }]}>
                    {title}
                </Text>
                <Text
                    numberOfLines={1}
                    style={[
                        current ? styles.state : styles.byline,
                        { color: current ? palette.accent : palette.ink3 },
                    ]}
                >
                    {byline}
                </Text>
            </View>
            <Text style={[styles.folio, { color: current ? palette.accent : palette.ink2 }]}>
                {folio}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 8,
        paddingVertical: 9,
        borderBottomWidth: 1,
    },
    number: { width: 22, fontFamily: FONT.serifMedium, fontSize: 13 },
    text: { flex: 1, minWidth: 0 },
    title: { fontFamily: FONT.serifMedium, fontSize: 17, lineHeight: 21 },
    byline: { ...SERIF_ITALIC, fontSize: 13.5, lineHeight: 18, marginTop: 1 },
    state: { fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 18, marginTop: 1 },
    folio: { fontFamily: FONT.sansMedium, fontSize: 13, fontVariant: ["tabular-nums"] },
});
