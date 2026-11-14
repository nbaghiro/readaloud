import { View, type StyleProp, type ViewStyle } from "react-native";
import { usePalette } from "./use-palette.ts";

/** A 1 pt ink rule, for section heads, the running head and the algorithm. */
export function Rule({ weight = 1, style }: { weight?: number; style?: StyleProp<ViewStyle> }) {
    const palette = usePalette();
    return <View style={[{ height: weight, backgroundColor: palette.rule }, style]} />;
}

/** The masthead's 3 pt double rule: two 1 pt lines with a 1 pt gap. */
export function DoubleRule({ style }: { style?: StyleProp<ViewStyle> }) {
    const palette = usePalette();
    return (
        <View
            style={[
                { height: 3, borderTopWidth: 1, borderBottomWidth: 1, borderColor: palette.rule },
                style,
            ]}
        />
    );
}

/** The quiet line between rows. */
export function Hairline({ style }: { style?: StyleProp<ViewStyle> }) {
    const palette = usePalette();
    return <View style={[{ height: 1, backgroundColor: palette.line }, style]} />;
}
