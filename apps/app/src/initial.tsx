import { StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/** A voice's or an account's initial in a pale circle, in place of a portrait. */
export function Initial({ name }: { name: string }) {
    const palette = usePalette();
    return (
        <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.circle, { backgroundColor: palette.wash }]}
        >
            <Text style={[styles.text, { color: palette.accent }]}>
                {name.slice(0, 1).toUpperCase()}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    circle: {
        width: 32,
        height: 32,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
    },
    text: { fontFamily: FONT.sansSemiBold, fontSize: 13 },
});
