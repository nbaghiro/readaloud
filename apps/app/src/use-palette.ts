import { useColorScheme } from "react-native";
import { DARK, LIGHT, type Palette } from "./theme.ts";

/**
 * The palette for the current scheme. The in-app override is applied with
 * `Appearance.setColorScheme`, so this and native views (sheets, the status bar) agree.
 */
export function usePalette(): Palette {
    return useColorScheme() === "dark" ? DARK : LIGHT;
}
