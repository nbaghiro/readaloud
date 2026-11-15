import { FIELDS } from "@readaloud/core/fields";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { FONT } from "./fonts.ts";
import { Icon } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * The arXiv fields as a two-column grid of check boxes, each with its category codes. At the
 * largest text sizes it becomes one column.
 */
export function FieldGrid({
    chosen,
    onToggle,
}: {
    chosen: readonly string[];
    onToggle: (id: string) => void;
}) {
    const palette = usePalette();
    const { fontScale } = useWindowDimensions();
    const columns = fontScale > 1.4 ? 1 : 2;
    return (
        <View style={[styles.grid, { borderTopColor: palette.rule }]}>
            {FIELDS.map((field, i) => {
                const on = chosen.includes(field.id);
                const second = columns === 2 && i % 2 === 1;
                return (
                    <Pressable
                        key={field.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${field.name}, ${field.categories.join(", ")}`}
                        onPress={() => onToggle(field.id)}
                        style={({ pressed }) => [
                            styles.cell,
                            { width: columns === 2 ? "50%" : "100%" },
                            { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
                            second && [styles.second, { borderLeftColor: palette.line }],
                        ]}
                    >
                        <View
                            style={[
                                styles.box,
                                on
                                    ? { backgroundColor: palette.fill, borderColor: palette.fill }
                                    : { borderColor: palette.line2 },
                            ]}
                        >
                            {on ? <Icon name="check" color={palette.onAccent} size={14} /> : null}
                        </View>
                        <View style={styles.text}>
                            <Text
                                style={[styles.name, { color: on ? palette.accent : palette.ink }]}
                            >
                                {field.name}
                            </Text>
                            <Text style={[styles.codes, { color: palette.ink3 }]}>
                                {field.categories.join(" · ")}
                            </Text>
                        </View>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        marginTop: 18,
        marginHorizontal: 22,
        borderTopWidth: 1,
    },
    cell: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 9,
        paddingVertical: 11,
        paddingRight: 8,
        borderBottomWidth: 1,
    },
    second: { borderLeftWidth: 1, paddingLeft: 12 },
    box: {
        width: 19,
        height: 19,
        borderRadius: 3,
        borderWidth: 1.5,
        marginTop: 2,
        alignItems: "center",
        justifyContent: "center",
    },
    text: { flex: 1, minWidth: 0 },
    name: { fontFamily: FONT.serifMedium, fontSize: 17, lineHeight: 20 },
    codes: { fontFamily: FONT.sans, fontSize: 11.5, marginTop: 2 },
});
