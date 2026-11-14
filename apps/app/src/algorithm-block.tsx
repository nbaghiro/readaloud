import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * An algorithm or code listing between heavier rules, with its title and an italic note that it's
 * announced in one sentence rather than read line by line.
 */
export function AlgorithmBlock({
    label,
    title,
    lines,
    current,
    onPress,
    onLongPress,
}: {
    label: string;
    title: string;
    lines: readonly string[];
    current: boolean;
    onPress: () => void;
    onLongPress: () => void;
}) {
    const palette = usePalette();
    return (
        <View>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label}. ${title}`}
                accessibilityHint="Plays from this announcement"
                onPress={onPress}
                onLongPress={onLongPress}
                style={[
                    styles.block,
                    { borderColor: palette.rule },
                    current && { backgroundColor: palette.wash },
                ]}
            >
                <Text
                    style={[styles.head, { color: palette.ink, borderBottomColor: palette.rule }]}
                >
                    <Text style={styles.label}>{label}</Text>
                    {title === "" ? "" : `  ${title}`}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <Text style={[styles.code, { color: palette.ink2 }]}>{lines.join("\n")}</Text>
                </ScrollView>
            </Pressable>
            <Text style={[styles.note, { color: palette.ink3 }]}>
                Announced in one sentence, not read line by line.
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    block: {
        borderTopWidth: 1.5,
        borderBottomWidth: 1.5,
        paddingBottom: 6,
        marginTop: 6,
        marginBottom: 4,
    },
    head: {
        fontFamily: FONT.serif,
        fontSize: 15,
        lineHeight: 21,
        borderBottomWidth: 1,
        paddingVertical: 3,
        marginBottom: 4,
    },
    label: { fontFamily: FONT.serifSemiBold },
    code: { fontFamily: FONT.mono, fontSize: 12, lineHeight: 19.8 },
    note: { ...SERIF_ITALIC, fontSize: 13.5, marginBottom: 10 },
});
