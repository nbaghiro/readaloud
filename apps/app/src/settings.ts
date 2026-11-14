import type { ReadingSettings } from "@readaloud/core/library-sync";
import { useEffect } from "react";
import { Appearance } from "react-native";
import { storedSettings, useStoredSettings, writeSettings } from "./library.ts";

/** The signed-in account's reading settings, synced like the rest of the library. */
export function useSettings(): ReadingSettings {
    return useStoredSettings();
}

export function readSettings(): ReadingSettings {
    return storedSettings();
}

export function updateSettings(patch: Partial<ReadingSettings>): ReadingSettings {
    const next = writeSettings(patch);
    applyTheme(next.theme);
    return next;
}

/** Follows the system, or overrides it for the app and its native views (sheets, status bar). */
export function applyTheme(theme: ReadingSettings["theme"]): void {
    Appearance.setColorScheme(theme === "system" ? "unspecified" : theme);
}

/** Keeps the app's appearance on the stored theme, including after a pull changes it. */
export function useAppliedTheme(enabled: boolean): void {
    const { theme } = useStoredSettings();
    useEffect(() => {
        applyTheme(enabled ? theme : "system");
    }, [enabled, theme]);
}
