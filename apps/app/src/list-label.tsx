import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Label } from "./type.tsx";

/** The small-capital label over a group of rows: "Or choose a file", "Skip while reading". */
export function ListLabel({ title, style }: { title: string; style?: StyleProp<ViewStyle> }) {
    return (
        <View accessibilityRole="header" style={[styles.head, style]}>
            <Label>{title}</Label>
        </View>
    );
}

const styles = StyleSheet.create({
    head: { marginTop: 26, marginHorizontal: 22, marginBottom: 8 },
});
