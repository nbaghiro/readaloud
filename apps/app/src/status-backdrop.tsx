import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "./use-palette.ts";

/** The page colour behind the status bar, so a scrolled tab doesn't run under the clock. */
export function StatusBackdrop() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    return (
        <View
            pointerEvents="none"
            style={[styles.backdrop, { height: insets.top, backgroundColor: palette.bg }]}
        />
    );
}

const styles = StyleSheet.create({
    backdrop: { position: "absolute", top: 0, left: 0, right: 0 },
});
