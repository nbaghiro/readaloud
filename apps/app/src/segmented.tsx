import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/** A segmented control on a `sunk` well: line spacing, highlight, theme. */
export function Segmented<T extends string>({
    options,
    value,
    onChange,
}: {
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}) {
    const palette = usePalette();
    return (
        <View style={[styles.well, { backgroundColor: palette.sunk }]} accessibilityRole="tablist">
            {options.map((option) => {
                const on = option.value === value;
                return (
                    <Pressable
                        key={option.value}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        onPress={() => onChange(option.value)}
                        style={[
                            styles.option,
                            on && styles.on,
                            on && { backgroundColor: palette.raised },
                        ]}
                    >
                        <Text style={[styles.label, { color: on ? palette.ink : palette.ink2 }]}>
                            {option.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    well: { flexDirection: "row", borderRadius: 9, padding: 3, gap: 2 },
    option: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 7 },
    on: {
        shadowColor: "#000000",
        shadowOpacity: 0.1,
        shadowRadius: 1,
        shadowOffset: { width: 0, height: 1 },
    },
    label: { fontFamily: FONT.sansMedium, fontSize: 13 },
});
