import type { IngestJob } from "@readaloud/core/ingest";
import type { SkipSettings } from "@readaloud/core/library-sync";
import { timeline, sectionWords } from "@readaloud/core/progress";
import { defaultSelection, isSectionOn, toggleSection } from "@readaloud/core/sections";
import { documentStats, findingsSentence } from "@readaloud/core/stats";
import { durationMs, formatClock, minutes } from "@readaloud/core/timing";
import { router } from "expo-router";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Button } from "./button.tsx";
import { useDocument } from "./document-files.ts";
import { FONT } from "./fonts.ts";
import { saveProgress, useProgress } from "./library.ts";
import { ListLabel } from "./list-label.tsx";
import { Group, OptionRow } from "./option-row.tsx";
import { updateSettings, useSettings } from "./settings.ts";
import { Toggle } from "./toggle.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const SKIP_ROWS: { key: keyof SkipSettings; title: string; note: string }[] = [
    { key: "citations", title: "Inline citations", note: "Such as [Arora & Lin, 2023] or [14]" },
    { key: "footnotes", title: "Footnotes", note: "Markers and the notes themselves" },
    { key: "references", title: "Reference list", note: "The bibliography at the end" },
    {
        key: "captions",
        title: "Figure and table captions",
        note: "Turn off to hear them after the paragraph",
    },
    { key: "headers", title: "Page headers and numbers", note: "Running titles, journal names" },
];

function citationNote(count: number): string {
    if (count === 0) return "None found in this paper";
    return `${count} found in this paper`;
}

/**
 * "Choose what to hear": the paper's sections with their listening times and the skips, before
 * the first listen. Choices are saved as they're made, so leaving keeps them.
 */
export function ChooseSections({ job, documentId }: { job: IngestJob; documentId: string }) {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const loaded = useDocument(documentId);
    const progress = useProgress(documentId);
    const { skip, speed } = useSettings();
    const document = loaded.state === "ready" ? loaded.document : null;
    const selection = useMemo(() => progress?.sections ?? {}, [progress]);

    const times = useMemo(() => {
        if (document === null) return null;
        const whole = timeline(document, defaultSelection(document), skip);
        const chosen = timeline(document, selection, skip);
        return {
            section: (id: string) => formatClock(durationMs(sectionWords(whole, id), speed)),
            total: Math.max(1, minutes(chosen.totalWords, speed)),
        };
    }, [document, selection, skip, speed]);

    if (document === null || times === null) {
        return (
            <View style={styles.wait}>
                {loaded.state === "error" ? (
                    <>
                        <Text style={[styles.intro, { color: palette.ink2 }]}>
                            {loaded.error.message}
                        </Text>
                        <View style={styles.retry}>
                            <Button label="Try again" onPress={loaded.retry} />
                        </View>
                    </>
                ) : (
                    <ActivityIndicator color={palette.ink3} />
                )}
            </View>
        );
    }

    const findings = job.findings ?? documentStats(document);
    const toggle = (sectionId: string) => {
        saveProgress(documentId, { sections: toggleSection(document, selection, sectionId) });
    };
    const listen = () => {
        // The reader opens over Home, as the design's "Start listening" does.
        router.dismissAll();
        router.push({ pathname: "/reader/[id]", params: { id: documentId, play: "1" } });
    };

    return (
        <View style={styles.page}>
            <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}>
                <Display>Choose what to hear</Display>
                <Text style={[styles.intro, { color: palette.ink2 }]}>
                    {findingsSentence(findings)} Turn off anything you want to skip; you can change
                    this later from the reader.
                </Text>
                <Group style={styles.sections}>
                    {document.sections.map((section, i) => {
                        const on = isSectionOn(selection, section.id);
                        return (
                            <Pressable
                                key={section.id}
                                accessibilityRole="switch"
                                accessibilityLabel={`${section.title}, ${times.section(section.id)}`}
                                accessibilityState={{ checked: on }}
                                onPress={() => toggle(section.id)}
                                style={({ pressed }) => [
                                    styles.row,
                                    i > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                                    { opacity: pressed ? 0.6 : 1 },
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
                                <View style={styles.text}>
                                    <Text
                                        numberOfLines={2}
                                        style={[
                                            styles.title,
                                            { color: on ? palette.ink : palette.ink3 },
                                        ]}
                                    >
                                        {section.title}
                                    </Text>
                                    <Text style={[styles.time, { color: palette.ink3 }]}>
                                        {times.section(section.id)}
                                    </Text>
                                </View>
                                <Toggle on={on} />
                            </Pressable>
                        );
                    })}
                </Group>
                <ListLabel title="Skip while reading" />
                <Group>
                    {SKIP_ROWS.map((row, i) => (
                        <OptionRow
                            key={row.key}
                            first={i === 0}
                            title={row.title}
                            note={
                                row.key === "citations"
                                    ? citationNote(findings.citations)
                                    : row.note
                            }
                            trailing={<Toggle on={skip[row.key]} />}
                            onPress={() =>
                                updateSettings({ skip: { ...skip, [row.key]: !skip[row.key] } })
                            }
                        />
                    ))}
                </Group>
            </ScrollView>
            <View
                pointerEvents="box-none"
                style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
            >
                <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                    <Defs>
                        <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={palette.bg} stopOpacity={0} />
                            <Stop offset="0.3" stopColor={palette.bg} stopOpacity={1} />
                        </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#fade)" />
                </Svg>
                <Button label={`Start listening · ${times.total} min`} onPress={listen} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    wait: { flex: 1, justifyContent: "center" },
    retry: { marginTop: 18, marginHorizontal: 22 },
    intro: { fontFamily: FONT.sans, fontSize: 15.5, lineHeight: 23, marginHorizontal: 22 },
    sections: { marginTop: 14 },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
    number: { width: 30, fontFamily: FONT.sansMedium, fontSize: 12.5 },
    text: { flex: 1, minWidth: 0 },
    title: { fontFamily: FONT.sansMedium, fontSize: 15 },
    time: { fontFamily: FONT.sans, fontSize: 12.5, marginTop: 1, fontVariant: ["tabular-nums"] },
    foot: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingTop: 16,
        paddingHorizontal: 22,
    },
});
