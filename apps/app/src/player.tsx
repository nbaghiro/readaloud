import type { Document, SentenceRef } from "@readaloud/core/document";
import type { SkipSettings } from "@readaloud/core/library-sync";
import { sentenceAtFraction } from "@readaloud/core/progress";
import { sentenceIndex } from "@readaloud/core/reading-order";
import { formatClock } from "@readaloud/core/timing";
import type { Voice } from "@readaloud/core/voices";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { backend } from "./backend.ts";
import { IconButton, PlayButton } from "./button.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { MathText } from "./math-text.tsx";
import { PageThumbnail } from "./page-thumbnail.tsx";
import { DoubleRule } from "./rules.tsx";
import { jumpTo, stepSection, stepSentence, toggle } from "./playback.ts";
import { authorLine } from "./reader.tsx";
import { useReadingPosition } from "./reading-position.ts";
import { Scrubber } from "./scrubber.tsx";
import { SectionStrip } from "./section-strip.tsx";
import { useSettings } from "./settings.ts";
import { TopBar } from "./top-bar.tsx";
import { CHROME_SCALE, Label, SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const QUOTE_LINES = 4;

const SKIP_NAMES: readonly [keyof SkipSettings, string][] = [
    ["citations", "citations"],
    ["references", "references"],
    ["footnotes", "footnotes"],
    ["captions", "captions"],
    ["headers", "headers"],
];

function skipping(skips: SkipSettings): string {
    const names = SKIP_NAMES.filter(([key]) => skips[key]).map(([, name]) => name);
    if (names.length === 0) return "nothing";
    if (names.length <= 2) return names.join(", ");
    return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

/** The sentence being read as it's shown on the page, for the pull quote. */
function NowSentence({ doc, at, size }: { doc: Document; at: SentenceRef | null; size: number }) {
    const palette = usePalette();
    const settings = useSettings();
    const index = useMemo(() => sentenceIndex(doc), [doc]);
    const entry = at === null ? undefined : index.get(at.sentenceId);
    if (entry === undefined) return null;
    const block = doc.sections
        .find((section) => section.id === entry.sectionId)
        ?.blocks.find((candidate) => candidate.id === entry.blockId);
    if (block?.type === "equation") return <MathText tex={block.tex} size={size} />;
    const { sentence } = entry;
    if (sentence.spoken !== undefined && sentence.role !== "heading") {
        return <Text>{sentence.spoken}</Text>;
    }
    return (
        <Text>
            {sentence.spans.map((span, i) => {
                switch (span.kind) {
                    case "math":
                        return <MathText key={i} tex={span.tex} size={size} />;
                    case "citation":
                        return settings.skip.citations ? (
                            <Text
                                key={i}
                                style={[
                                    styles.citation,
                                    { fontSize: size * 0.58, color: palette.skip },
                                ]}
                            >
                                {span.text}
                            </Text>
                        ) : (
                            span.text
                        );
                    case "footnoteMark":
                        return null;
                    case "emphasis":
                        return (
                            <Text key={i} style={span.style === "italic" ? SERIF_ITALIC : null}>
                                {span.text}
                            </Text>
                        );
                    default:
                        return span.text;
                }
            })}
        </Text>
    );
}

/** The full player: page overview, the sentence as a pull quote, transport, and its settings. */
export function Player() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const settings = useSettings();
    const position = useReadingPosition();
    const [voice, setVoice] = useState<Voice | null>(null);
    const { fontScale } = useWindowDimensions();

    useEffect(() => {
        let live = true;
        backend.voices
            .list()
            .then((voices) => {
                if (live)
                    setVoice(voices.find((candidate) => candidate.id === settings.voiceId) ?? null);
            })
            .catch(() => undefined);
        return () => {
            live = false;
        };
    }, [settings.voiceId]);

    const close = <IconButton icon="chevD" label="Close" onPress={() => router.back()} />;

    if (position === null) {
        return (
            <View style={[styles.screen, { backgroundColor: palette.bg }]}>
                <TopBar left={close} center={<Label>now reading</Label>} />
                <Text style={[styles.empty, { color: palette.ink3 }]}>
                    Open a paper from your library to start listening.
                </Text>
            </View>
        );
    }

    const { doc, playback } = position;
    const playing = playback.status === "playing" || playback.status === "preparing";
    const band = 10 + position.pageAt * 78;
    const voiceName = voice === null ? settings.voiceId : `${voice.name}, ${voice.accent}`;

    return (
        <View style={[styles.screen, { backgroundColor: palette.bg }]}>
            <TopBar
                left={close}
                center={<Label>now reading</Label>}
                right={
                    <IconButton
                        icon="dots"
                        label="Notes"
                        onPress={() =>
                            router.push({ pathname: "/notes/[id]", params: { id: doc.id } })
                        }
                    />
                }
            />
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
                <DoubleRule style={styles.double} />
                <View style={styles.article}>
                    <View style={styles.articleText}>
                        <Text
                            numberOfLines={2}
                            maxFontSizeMultiplier={CHROME_SCALE}
                            style={[styles.kicker, { color: palette.accent }]}
                        >
                            {position.section}
                        </Text>
                        <Text
                            numberOfLines={4}
                            maxFontSizeMultiplier={CHROME_SCALE}
                            style={[styles.title, { color: palette.ink }]}
                        >
                            {doc.title}
                        </Text>
                        <Text style={[styles.byline, { color: palette.ink2 }]}>
                            {authorLine(doc)}
                        </Text>
                    </View>
                    <PageThumbnail
                        width={84}
                        height={109}
                        first={position.page === 1}
                        figure
                        band={band}
                    />
                </View>
                <View
                    style={[
                        styles.quote,
                        { borderTopColor: palette.rule, borderBottomColor: palette.rule },
                    ]}
                >
                    {/* A steady 20 pt quote in a box of fixed height, so the transport stays put;
                        a sentence longer than the box scrolls inside it. */}
                    <ScrollView
                        key={playback.at?.sentenceId ?? "none"}
                        style={{ height: QUOTE_LINES * 28 * fontScale }}
                        nestedScrollEnabled
                    >
                        <Text
                            testID="now-sentence"
                            style={[styles.quoteText, { color: palette.ink }]}
                        >
                            <NowSentence doc={doc} at={playback.at} size={20} />
                        </Text>
                    </ScrollView>
                    <SmallCaps
                        testID="now-place"
                        size={12}
                        color={palette.ink3}
                        style={styles.quoteMeta}
                    >
                        {[
                            position.sentence === null
                                ? null
                                : `sentence ${position.sentence.index} of ${position.sentence.count}`,
                            `page ${position.page} of ${position.pageCount}`,
                        ]
                            .filter(Boolean)
                            .join(" · ")}
                    </SmallCaps>
                </View>
                <View style={styles.strip}>
                    <SectionStrip cells={position.cells} playing={playing} />
                </View>
                <View style={styles.scrubber}>
                    <Scrubber
                        fraction={position.fraction}
                        ticks={position.ticks}
                        elapsed={formatClock(position.elapsedMs)}
                        middle={position.section}
                        remaining={`−${formatClock(position.msLeft)}`}
                        onSeek={(fraction) => {
                            const target = sentenceAtFraction(position.line, fraction);
                            if (target !== null) jumpTo(target);
                        }}
                    />
                </View>
                <View style={styles.transport}>
                    <IconButton
                        icon="prevsec"
                        label="Previous section"
                        onPress={() => stepSection(-1)}
                    />
                    <IconButton
                        icon="prev"
                        label="Previous sentence"
                        onPress={() => stepSentence(-1)}
                    />
                    <PlayButton playing={playing} onPress={toggle} size={66} />
                    <IconButton icon="next" label="Next sentence" onPress={() => stepSentence(1)} />
                    <IconButton
                        icon="nextsec"
                        label="Next section"
                        onPress={() => stepSection(1)}
                    />
                </View>
                <View style={styles.table}>
                    {(
                        [
                            ["speed", `${settings.speed.toFixed(2)}×`, "/sheet/speed"],
                            ["voice", voiceName, "/sheet/voice"],
                            ["skipping", skipping(settings.skip), "/sheet/sections"],
                        ] as const
                    ).map(([label, value, href], index) => (
                        <Pressable
                            key={label}
                            accessibilityRole="button"
                            accessibilityLabel={`${label}, ${value}`}
                            onPress={() => router.push(href)}
                            style={({ pressed }) => [
                                styles.tableRow,
                                { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
                                index === 0 && { borderTopWidth: 1, borderTopColor: palette.rule },
                            ]}
                        >
                            <SmallCaps size={13} color={palette.ink3}>
                                {label}
                            </SmallCaps>
                            <Text
                                numberOfLines={1}
                                style={[styles.tableValue, { color: palette.ink }]}
                            >
                                {value}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    empty: { ...SERIF_ITALIC, fontSize: 15, textAlign: "center", margin: 22 },
    double: { marginTop: 4, marginHorizontal: 22 },
    article: {
        marginHorizontal: 22,
        paddingTop: 12,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 14,
    },
    articleText: { flex: 1, minWidth: 0 },
    kicker: { fontFamily: FONT.sansSemiBold, fontSize: 12, letterSpacing: 0.5 },
    title: { fontFamily: FONT.serifMedium, fontSize: 24, lineHeight: 27, marginVertical: 8 },
    byline: { ...SERIF_ITALIC, fontSize: 15 },
    quote: {
        marginTop: 18,
        marginHorizontal: 22,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
    },
    quoteText: { fontFamily: FONT.serif, fontSize: 20, lineHeight: 28 },
    quoteMeta: { marginTop: 8 },
    citation: { fontFamily: FONT.sansMedium, textDecorationLine: "line-through" },
    strip: { marginTop: 16, marginHorizontal: 22 },
    scrubber: { marginTop: 12, marginHorizontal: 22 },
    transport: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        marginTop: 12,
    },
    table: { marginTop: 16, marginHorizontal: 22 },
    tableRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 16,
        paddingVertical: 8,
        borderBottomWidth: 1,
    },
    tableValue: { flexShrink: 1, fontFamily: FONT.serifMedium, fontSize: 15 },
});
