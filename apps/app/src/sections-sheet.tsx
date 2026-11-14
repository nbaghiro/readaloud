import { firstSentenceOf } from "@readaloud/core/reading-order";
import { isSectionOn, toggleSection } from "@readaloud/core/sections";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { jumpTo, setSelection } from "./playback.ts";
import { useReadingPosition } from "./reading-position.ts";
import { SheetPage } from "./sheet-page.tsx";
import { Toggle } from "./toggle.tsx";
import { usePalette } from "./use-palette.ts";
import { useSettings } from "./settings.ts";

/** Jump to a section, or switch one off, for the paper being read. */
export function SectionsSheet() {
    const palette = usePalette();
    const settings = useSettings();
    const position = useReadingPosition();
    if (position === null) {
        return (
            <SheetPage title="Sections" subtitle="Open a paper to choose its sections.">
                <View />
            </SheetPage>
        );
    }
    const { doc, playback, times } = position;
    const playing = playback.status === "playing" || playback.status === "preparing";
    return (
        <SheetPage
            title="Sections"
            subtitle="Tap a section to jump there. Turn one off to skip it."
            scroll
        >
            <View style={styles.list}>
                {doc.sections.map((section, index) => {
                    const on = isSectionOn(playback.selection, section.id);
                    const current = playback.at?.sectionId === section.id;
                    const jump = () => {
                        if (!on) setSelection(toggleSection(doc, playback.selection, section.id));
                        const start = firstSentenceOf(doc, section.id);
                        if (start !== null) jumpTo(start);
                        router.back();
                    };
                    return (
                        <View
                            key={section.id}
                            style={[
                                styles.row,
                                index > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.number,
                                    { color: on ? palette.accent : palette.ink3 },
                                ]}
                            >
                                {section.number === "" ? "§" : `§${section.number}`}
                            </Text>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityHint="Jumps to this section"
                                onPress={jump}
                                style={styles.text}
                            >
                                <Text
                                    numberOfLines={2}
                                    style={[
                                        styles.title,
                                        {
                                            color: current
                                                ? palette.accent
                                                : on
                                                  ? palette.ink
                                                  : palette.ink3,
                                        },
                                    ]}
                                >
                                    {section.title}
                                    {current ? (playing ? " · playing" : " · paused") : ""}
                                </Text>
                                <Text style={[styles.time, { color: palette.ink3 }]}>
                                    {times.get(section.id) ?? ""}
                                </Text>
                            </Pressable>
                            <Toggle
                                on={on}
                                label={`Include ${section.title}`}
                                onChange={() =>
                                    setSelection(toggleSection(doc, playback.selection, section.id))
                                }
                            />
                        </View>
                    );
                })}
                {doc.references.length > 0 ? (
                    <View style={[styles.row, { borderTopWidth: 1, borderTopColor: palette.line }]}>
                        <Text style={[styles.number, { color: palette.ink3 }]}>§</Text>
                        <View style={styles.text}>
                            <Text style={[styles.title, { color: palette.ink3 }]}>References</Text>
                            <Text style={[styles.time, { color: palette.ink3 }]}>
                                {settings.skip.references
                                    ? "Skipped. Change in Settings."
                                    : "Read after the last section. Change in Settings."}
                            </Text>
                        </View>
                    </View>
                ) : null}
            </View>
        </SheetPage>
    );
}

const styles = StyleSheet.create({
    list: { marginTop: 10 },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
    number: { width: 30, fontFamily: FONT.sansMedium, fontSize: 12.5 },
    text: { flex: 1, minWidth: 0 },
    title: { fontFamily: FONT.sansMedium, fontSize: 15 },
    time: { fontFamily: FONT.sans, fontSize: 12.5, marginTop: 1, fontVariant: ["tabular-nums"] },
});
