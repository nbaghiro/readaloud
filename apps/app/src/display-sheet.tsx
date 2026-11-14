import type { ReadingSettings } from "@readaloud/core/library-sync";
import { Pressable, StyleSheet, Text, useColorScheme, View } from "react-native";
import { IconButton } from "./button.tsx";
import { FONT } from "./fonts.ts";
import { OptionRow } from "./option-row.tsx";
import { Radio } from "./radio.tsx";
import { READING_SIZE, readingFaces } from "./reader-page.tsx";
import { Segmented } from "./segmented.tsx";
import { updateSettings, useSettings } from "./settings.ts";
import { SheetPage } from "./sheet-page.tsx";
import { usePalette } from "./use-palette.ts";

const FONTS: readonly { id: ReadingSettings["font"]; name: string }[] = [
    { id: "garamond", name: "EB Garamond" },
    { id: "publicSans", name: "Public Sans" },
    { id: "atkinson", name: "Atkinson Hyperlegible" },
    { id: "lexend", name: "Lexend" },
];

const MIN_DELTA = -4;
const MAX_DELTA = 8;

/** Reading font, text size and theme, from the reader's top bar. */
export function DisplaySheet() {
    const palette = usePalette();
    const scheme = useColorScheme();
    const settings = useSettings();
    const size = READING_SIZE + settings.sizeDelta;
    const theme =
        settings.theme === "system" ? (scheme === "dark" ? "dark" : "light") : settings.theme;
    return (
        <SheetPage title="Text and display">
            <View style={styles.fonts}>
                {FONTS.map((font, index) => (
                    <Pressable
                        key={font.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: settings.font === font.id }}
                        onPress={() => updateSettings({ font: font.id })}
                        style={[
                            styles.font,
                            index > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                        ]}
                    >
                        <Text
                            style={[
                                styles.fontName,
                                readingFaces(font.id).regular,
                                { color: palette.ink },
                            ]}
                        >
                            {font.name}
                        </Text>
                        <Radio on={settings.font === font.id} />
                    </Pressable>
                ))}
            </View>
            <View style={styles.rows}>
                <OptionRow
                    first
                    title="Text size"
                    trailing={
                        <View style={styles.stepper}>
                            <IconButton
                                label="Smaller"
                                disabled={settings.sizeDelta <= MIN_DELTA}
                                onPress={() =>
                                    updateSettings({
                                        sizeDelta: Math.max(MIN_DELTA, settings.sizeDelta - 1),
                                    })
                                }
                            >
                                <Text style={[styles.sign, { color: palette.ink }]}>−</Text>
                            </IconButton>
                            <Text style={[styles.size, { color: palette.ink }]}>{size}</Text>
                            <IconButton
                                label="Larger"
                                disabled={settings.sizeDelta >= MAX_DELTA}
                                onPress={() =>
                                    updateSettings({
                                        sizeDelta: Math.min(MAX_DELTA, settings.sizeDelta + 1),
                                    })
                                }
                            >
                                <Text style={[styles.sign, { color: palette.ink }]}>+</Text>
                            </IconButton>
                        </View>
                    }
                />
                <OptionRow
                    title="Theme"
                    trailing={
                        <Segmented
                            options={[
                                { value: "light", label: "Light" },
                                { value: "dark", label: "Dark" },
                            ]}
                            value={theme}
                            onChange={(value) => updateSettings({ theme: value })}
                        />
                    }
                />
            </View>
        </SheetPage>
    );
}

const styles = StyleSheet.create({
    fonts: { marginTop: 10 },
    font: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
    fontName: { flex: 1, fontSize: 17 },
    rows: { marginTop: 10 },
    stepper: { flexDirection: "row", alignItems: "center" },
    sign: { fontFamily: FONT.sans, fontSize: 18 },
    size: {
        width: 44,
        textAlign: "center",
        fontFamily: FONT.sans,
        fontSize: 15,
        fontVariant: ["tabular-nums"],
    },
});
