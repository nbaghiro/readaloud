import { StyleSheet, View } from "react-native";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

/** A 20 pt round mark; selected, it fills with ink blue and shows a check. */
export function Radio({ on }: { on: boolean }) {
    const palette = usePalette();
    return (
        <View
            style={[
                styles.radio,
                on
                    ? { borderColor: palette.fill, backgroundColor: palette.fill }
                    : { borderColor: palette.line2 },
            ]}
        >
            {on ? <Icon name="check" color={palette.onAccent} size={ICON_SIZE.small} /> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    radio: {
        width: 20,
        height: 20,
        borderRadius: 999,
        borderWidth: 1.5,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
});
