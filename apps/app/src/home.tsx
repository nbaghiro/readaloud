import type { LibraryItem, Progress } from "@readaloud/core/library-sync";
import { numberWord } from "@readaloud/core/number-words";
import { minutes } from "@readaloud/core/timing";
import { router, type Href } from "expo-router";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BRAND } from "./brand.ts";
import { useCollapsedSections } from "./collapsed-sections.ts";
import { ContentsRow } from "./contents-row.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { useAllProgress, useLibraryItems } from "./library.ts";
import { StatusBackdrop } from "./status-backdrop.tsx";
import { useNowReading, type NowReading } from "./now-reading.ts";
import { SectionHead } from "./section-head.tsx";
import { wordsPerMinute } from "./playback.ts";
import { useSession } from "./session.ts";
import { useSettings } from "./settings.ts";
import { SuggestionList } from "./suggestion-list.tsx";
import { Toast, useToast } from "./toast.tsx";
import { Masthead } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const CONTINUE_ROWS = 4;
/** More suggestions while the library is empty, so a new reader has a few to choose from. */
const SUGGESTION_ROWS = 3;
const SUGGESTION_ROWS_EMPTY = 5;

const SOURCES: { icon: IconName; title: string; note: string; href: Href }[] = [
    {
        icon: "upload",
        title: "Upload",
        note: "not in this version yet",
        href: { pathname: "/link", params: { mode: "file" } },
    },
    { icon: "scan", title: "Scan pages", note: "with the camera", href: "/scan" },
    {
        icon: "link",
        title: "Paste a link",
        note: "arXiv link or ID",
        href: { pathname: "/link", params: { mode: "link" } },
    },
    { icon: "mail", title: "Forward email", note: "newsletters", href: "/sheet/email" },
];

const ALSO: { label: string; href: Href }[] = [
    { label: "Paste text", href: "/sheet/paste" },
    { label: "Zotero", href: { pathname: "/link", params: { mode: "file" } } },
    { label: "Google Drive", href: { pathname: "/link", params: { mode: "file" } } },
    { label: "More", href: "/sheet/add" },
];

function inProgress(progress: Progress | undefined): boolean {
    return progress !== undefined && progress.finishedAt === null && progress.fraction > 0;
}

/**
 * The reading list: the paper being read first, then others part-way through by when they were
 * last opened, then papers not started yet, newest first. Finished papers are left out.
 */
function continueList(
    items: readonly LibraryItem[],
    all: readonly Progress[],
    now: NowReading | null,
): LibraryItem[] {
    const progress = new Map(all.map((entry) => [entry.id, entry]));
    const opened = all
        .filter((entry) => inProgress(entry) && entry.id !== now?.item.id)
        .map((entry) => items.find((item) => item.id === entry.id))
        .filter((item) => item !== undefined);
    const fresh = items.filter((item) => {
        const entry = progress.get(item.id);
        return entry === undefined || (entry.finishedAt === null && entry.fraction <= 0);
    });
    const list = [...(now !== null ? [now.item] : []), ...opened, ...fresh];
    return list.filter((item, i) => list.indexOf(item) === i).slice(0, CONTINUE_ROWS);
}

export function Home() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    // At accessibility text sizes the two columns are too narrow for a word, so they stack.
    const oneColumn = useWindowDimensions().fontScale > 1.5;
    const items = useLibraryItems();
    const all = useAllProgress();
    const { speed, voiceId } = useSettings();
    const now = useNowReading();
    const session = useSession();
    const sections = useCollapsedSections(session.status === "signedIn" ? session.accountId : null);
    const toast = useToast();
    const progress = useMemo(() => new Map(all.map((entry) => [entry.id, entry])), [all]);
    const rows = useMemo(() => continueList(items, all, now), [items, all, now]);
    const reading = items.filter((item) => inProgress(progress.get(item.id))).length;

    const open = (id: string) => router.push({ pathname: "/reader/[id]", params: { id } });
    const folio = (item: LibraryItem): string => {
        if (item.id === now?.item.id) return `${Math.max(1, Math.round(now.msLeft / 60_000))} min`;
        const entry = progress.get(item.id);
        const left = inProgress(entry) ? 1 - (entry?.fraction ?? 0) : 1;
        return `${Math.max(1, minutes(item.spokenWords * left, speed, wordsPerMinute(voiceId)))} min`;
    };

    return (
        <View style={{ flex: 1, backgroundColor: palette.bg }}>
            <ScrollView
                style={{ backgroundColor: palette.bg }}
                contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 16 }}
            >
                <Masthead
                    title={BRAND.wordmark}
                    left="reading list"
                    right={`${numberWord(reading)} in progress`}
                />

                <SectionHead title="Add a paper" />
                <View style={styles.sources}>
                    {SOURCES.map((source, i) => (
                        <Pressable
                            key={source.title}
                            accessibilityRole="button"
                            accessibilityLabel={`${source.title}, ${source.note}`}
                            onPress={() => router.push(source.href)}
                            style={({ pressed }) => [
                                styles.source,
                                oneColumn
                                    ? styles.sourceWide
                                    : i % 2 === 0
                                      ? styles.sourceLeft
                                      : [styles.sourceRight, { borderLeftColor: palette.line }],
                                { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
                            ]}
                        >
                            <Icon
                                name={source.icon}
                                color={palette.accent}
                                size={ICON_SIZE.small}
                                style={styles.sourceIcon}
                            />
                            <View style={styles.sourceText}>
                                <Text style={[styles.sourceTitle, { color: palette.ink }]}>
                                    {source.title}
                                </Text>
                                <Text style={[styles.sourceNote, { color: palette.ink3 }]}>
                                    {source.note}
                                </Text>
                            </View>
                        </Pressable>
                    ))}
                </View>
                <View style={styles.also}>
                    {ALSO.map((link, i) => (
                        <View key={link.label} style={styles.alsoItem}>
                            {i > 0 ? (
                                <Text style={[styles.alsoText, { color: palette.ink3 }]}>
                                    {" · "}
                                </Text>
                            ) : null}
                            <Pressable
                                accessibilityRole="button"
                                hitSlop={8}
                                onPress={() => router.push(link.href)}
                            >
                                <Text style={[styles.alsoText, { color: palette.ink2 }]}>
                                    {link.label}
                                </Text>
                            </Pressable>
                        </View>
                    ))}
                </View>

                <SectionHead
                    title="Continue"
                    collapsed={sections.collapsed("continue")}
                    onToggle={() => sections.toggle("continue")}
                    {...(items.length > 0
                        ? { link: "All papers", onLink: () => router.navigate("/library") }
                        : {})}
                />
                {sections.collapsed("continue") ? null : (
                    <View style={styles.toc}>
                        {rows.map((item, i) => {
                            const current = item.id === now?.item.id;
                            return (
                                <ContentsRow
                                    key={item.id}
                                    number={i + 1}
                                    title={item.title}
                                    byline={
                                        current
                                            ? [
                                                  now?.playing ? "Playing" : "Paused",
                                                  ...(now?.section ? [now.section] : []),
                                              ].join(" · ")
                                            : item.byline
                                    }
                                    folio={folio(item)}
                                    current={current}
                                    onPress={() => open(item.id)}
                                />
                            );
                        })}
                        {rows.length === 0 ? (
                            <Text style={[styles.empty, { color: palette.ink3 }]}>
                                {items.length === 0
                                    ? "Papers you add will appear here. You could start with one of the suggestions below."
                                    : "You've finished everything in your library."}
                            </Text>
                        ) : null}
                    </View>
                )}

                <SectionHead
                    title="Suggestions"
                    collapsed={sections.collapsed("suggestions")}
                    onToggle={() => sections.toggle("suggestions")}
                    link="All suggestions"
                    onLink={() => router.push("/suggestions")}
                />
                {sections.collapsed("suggestions") ? null : (
                    <View style={styles.toc}>
                        <SuggestionList
                            limit={items.length === 0 ? SUGGESTION_ROWS_EMPTY : SUGGESTION_ROWS}
                            toast={toast}
                        />
                    </View>
                )}
            </ScrollView>
            <StatusBackdrop />
            <Toast state={toast} bottom={24} />
        </View>
    );
}

const styles = StyleSheet.create({
    sources: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: 22 },
    source: {
        width: "50%",
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 1,
    },
    sourceLeft: { paddingRight: 10 },
    sourceWide: { width: "100%" },
    sourceRight: { paddingLeft: 12, borderLeftWidth: 1 },
    sourceIcon: { marginTop: 1 },
    sourceText: { flex: 1, minWidth: 0 },
    sourceTitle: { fontFamily: FONT.sansMedium, fontSize: 14, lineHeight: 19 },
    sourceNote: { ...SERIF_ITALIC, fontSize: 13, lineHeight: 17 },
    also: { flexDirection: "row", flexWrap: "wrap", marginTop: 8, marginHorizontal: 22 },
    alsoItem: { flexDirection: "row" },
    alsoText: { fontFamily: FONT.serif, fontSize: 13 },
    toc: { marginHorizontal: 22 },
    empty: { ...SERIF_ITALIC, fontSize: 15, paddingVertical: 10 },
});
