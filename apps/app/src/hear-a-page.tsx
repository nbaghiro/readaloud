import type { Sentence } from "@readaloud/core/document";
import type { SkipSettings } from "@readaloud/core/library-sync";
import { canUseVoice } from "@readaloud/core/plan";
import { documentWords } from "@readaloud/core/progress";
import type { PlanState } from "@readaloud/core/purchases";
import { sentenceIndex } from "@readaloud/core/reading-order";
import { spokenSentence } from "@readaloud/core/speech";
import { durationMs, formatClock } from "@readaloud/core/timing";
import type { Voice } from "@readaloud/core/voices";
import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Chip } from "./chip.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { ONBOARDING_SAMPLE } from "./onboarding-sample.ts";
import { PlayButton } from "./button.tsx";
import {
    closePlayback,
    openDocument,
    play,
    playingSample,
    setSampleSettings,
    toggle,
    usePlayback,
    wordsPerMinute,
} from "./playback.ts";
import { ReaderPage } from "./reader-page.tsx";
import { useSettings } from "./settings.ts";
import { Toggle } from "./toggle.tsx";
import { CHROME_SCALE, SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";
import { useVoiceChoices } from "./voice-choices.ts";

export const SAMPLE_SPEEDS = [1, 1.2, 1.5, 2] as const;

/** The page's height at the default text size; it grows with larger text. */
const PAGE_HEIGHT = 196;
const NO_TIMES: ReadonlyMap<string, string> = new Map();
const INDEX = sentenceIndex(ONBOARDING_SAMPLE);

export type SampleChoice = { voiceId: string; speed: number; citations: boolean };

/**
 * Onboarding's first step: the opening of a real paper set by the reader's own page renderer,
 * played through the narration engine in a sample session. The sentence and word being read are
 * marked, the heard line shows the words the voice says, and the voice, speed and citation
 * switch change what plays straight away. Nothing is saved until onboarding saves the choice.
 */
export function HearAPage({
    choice,
    onChange,
    plan,
}: {
    choice: SampleChoice;
    onChange: (choice: SampleChoice) => void;
    plan: PlanState;
}) {
    const palette = usePalette();
    const settings = useSettings();
    const { fontScale } = useWindowDimensions();
    const voices = useVoiceChoices();
    const playback = usePlayback();
    const skip: SkipSettings = useMemo(
        () => ({ ...settings.skip, citations: choice.citations }),
        [settings.skip, choice.citations],
    );
    const ours = playback.documentId === ONBOARDING_SAMPLE.id && playingSample();
    const playing = ours && (playback.status === "playing" || playback.status === "preparing");

    useEffect(() => {
        setSampleSettings({ voiceId: choice.voiceId, speed: choice.speed, skip });
    }, [choice.voiceId, choice.speed, skip]);

    useEffect(
        () => () => {
            if (playingSample()) closePlayback();
        },
        [],
    );

    const onPlay = () => {
        if (ours) {
            toggle();
            return;
        }
        openDocument(ONBOARDING_SAMPLE, null, {
            force: true,
            sample: { voiceId: choice.voiceId, speed: choice.speed, skip },
        });
        play();
    };

    const words = useMemo(
        () => ({
            skipped: documentWords(ONBOARDING_SAMPLE, {}, { ...skip, citations: true }),
            read: documentWords(ONBOARDING_SAMPLE, {}, { ...skip, citations: false }),
        }),
        [skip],
    );
    const spokenCount = choice.citations ? words.skipped : words.read;
    const clock = formatClock(
        durationMs(spokenCount, choice.speed, wordsPerMinute(choice.voiceId)),
    );
    const extra = words.read - words.skipped;
    const othersSkipped = skip.footnotes && skip.references && skip.captions;
    const skipNote = choice.citations
        ? `Saves ${extra} words on this page.${othersSkipped ? " Footnotes, references and captions are skipped too." : ""}`
        : `Each one is read, such as “reference 13”. ${extra} more words on this page.`;

    const locked = voices.filter((voice) => !canUseVoice(plan, voice.id));
    const at = ours ? playback.at : null;

    return (
        <View>
            <View style={[styles.runningHead, { borderBottomColor: palette.rule }]}>
                <SmallCaps size={12.5} weight="regular" color={palette.ink3} numberOfLines={1}>
                    {ONBOARDING_SAMPLE.shortTitle}
                </SmallCaps>
            </View>
            <View style={{ height: PAGE_HEIGHT * Math.max(1, fontScale) }}>
                <ReaderPage
                    doc={ONBOARDING_SAMPLE}
                    kicker=""
                    authors=""
                    titled={false}
                    at={at}
                    word={ours ? playback.word : null}
                    playing={playing}
                    selection={{}}
                    settings={{ ...settings, skip, highlight: "word", sizeDelta: -2 }}
                    times={NO_TIMES}
                    onSentence={() => undefined}
                    onHold={() => undefined}
                    onInclude={() => undefined}
                />
            </View>

            <Heard
                sentence={at === null ? null : (INDEX.get(at.sentenceId)?.sentence ?? null)}
                word={ours ? playback.word : null}
                citations={choice.citations}
            />

            <View style={styles.controls}>
                <View style={styles.voiceRow}>
                    <PlayButton playing={playing} onPress={onPlay} size={52} />
                    <View style={styles.voices} accessibilityRole="radiogroup">
                        {voices.map((voice) => (
                            <VoiceChoice
                                key={voice.id}
                                voice={voice}
                                on={choice.voiceId === voice.id}
                                withPlan={!canUseVoice(plan, voice.id)}
                                onPress={() => onChange({ ...choice, voiceId: voice.id })}
                            />
                        ))}
                    </View>
                </View>
                {locked.length > 0 ? (
                    <Text style={[styles.note, { color: palette.ink3 }]}>
                        {`${listNames(locked.map((voice) => voice.name))} come with the plan.`}
                    </Text>
                ) : null}

                <View style={styles.speedRow}>
                    <SmallCaps size={13} color={palette.ink3} style={styles.speedLabel}>
                        speed
                    </SmallCaps>
                    {SAMPLE_SPEEDS.map((speed) => (
                        <Chip
                            key={speed}
                            label={`${speed}×`}
                            selected={choice.speed === speed}
                            onPress={() => onChange({ ...choice, speed })}
                            style={styles.speedChip}
                        />
                    ))}
                    <Text
                        accessibilityLabel={`This page takes ${clock} at ${choice.speed}×`}
                        maxFontSizeMultiplier={CHROME_SCALE}
                        style={[styles.clock, { color: palette.ink2 }]}
                    >
                        {clock}
                    </Text>
                </View>

                <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: choice.citations }}
                    accessibilityLabel="Skip citations"
                    accessibilityHint={skipNote}
                    onPress={() => onChange({ ...choice, citations: !choice.citations })}
                    style={[styles.toggleRow, { borderTopColor: palette.line }]}
                >
                    <View style={styles.toggleText}>
                        <Text style={[styles.toggleTitle, { color: palette.ink }]}>
                            Skip citations
                        </Text>
                        <Text style={[styles.toggleNote, { color: palette.ink3 }]}>{skipNote}</Text>
                    </View>
                    <Toggle on={choice.citations} />
                </Pressable>
            </View>
        </View>
    );
}

function listNames(names: readonly string[]): string {
    if (names.length <= 1) return names[0] ?? "";
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The words the voice says for the current sentence, with the one being spoken marked. */
function Heard({
    sentence,
    word,
    citations,
}: {
    sentence: Sentence | null;
    word: { span: number; word: number } | null;
    citations: boolean;
}) {
    const palette = usePalette();
    const parts = useMemo(() => {
        if (sentence === null) return null;
        const spoken = spokenSentence(sentence, { citations });
        const out: { text: string; on: boolean; cite: boolean }[] = [];
        let end = 0;
        for (const spokenWord of spoken.words) {
            if (spokenWord.start > end) {
                out.push({
                    text: spoken.text.slice(end, spokenWord.start),
                    on: false,
                    cite: false,
                });
            }
            const source = spokenWord.source;
            out.push({
                text: spoken.text.slice(spokenWord.start, spokenWord.start + spokenWord.length),
                on:
                    word !== null &&
                    source !== null &&
                    source.span === word.span &&
                    source.word === word.word,
                cite: source !== null && sentence.spans[source.span]?.kind === "citation",
            });
            end = spokenWord.start + spokenWord.length;
        }
        if (end < spoken.text.length) {
            out.push({ text: spoken.text.slice(end), on: false, cite: false });
        }
        return out;
    }, [sentence, word, citations]);

    return (
        <View
            accessible
            accessibilityLabel={
                parts === null
                    ? "Heard. Press play to hear this page."
                    : `Heard: ${parts.map((part) => part.text).join("")}`
            }
            style={[styles.heard, { borderTopColor: palette.line }]}
        >
            <Text numberOfLines={3} style={[styles.heardText, { color: palette.ink2 }]}>
                <Text style={[styles.heardLabel, { color: palette.ink3 }]}>heard </Text>
                {parts === null
                    ? "Press play to hear this page."
                    : parts.map((part, i) => (
                          <Text
                              key={i}
                              style={[
                                  part.on ? { color: palette.accent } : null,
                                  part.cite ? styles.cite : null,
                              ]}
                          >
                              {part.text}
                          </Text>
                      ))}
            </Text>
        </View>
    );
}

function VoiceChoice({
    voice,
    on,
    withPlan,
    onPress,
}: {
    voice: Voice;
    on: boolean;
    withPlan: boolean;
    onPress: () => void;
}) {
    const palette = usePalette();
    return (
        <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: !voice.available }}
            accessibilityLabel={`${voice.name}, ${voice.accent}${withPlan ? ", comes with the plan" : ""}`}
            disabled={!voice.available}
            hitSlop={4}
            onPress={onPress}
            style={({ pressed }) => [
                styles.voice,
                { opacity: voice.available ? (pressed ? 0.6 : 1) : 0.4 },
            ]}
        >
            <View
                style={[
                    styles.initial,
                    on
                        ? { backgroundColor: palette.fill, borderColor: palette.fill }
                        : { borderColor: palette.line2 },
                ]}
            >
                <Text
                    maxFontSizeMultiplier={CHROME_SCALE}
                    style={[styles.initialText, { color: on ? palette.onAccent : palette.ink }]}
                >
                    {voice.name.slice(0, 1)}
                </Text>
                {withPlan ? (
                    <View
                        style={[
                            styles.planMark,
                            { backgroundColor: palette.bg, borderColor: palette.ink3 },
                        ]}
                    />
                ) : null}
            </View>
            <Text
                maxFontSizeMultiplier={CHROME_SCALE}
                numberOfLines={1}
                style={[styles.voiceName, { color: on ? palette.accent : palette.ink3 }]}
            >
                {voice.name}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    runningHead: {
        marginTop: 16,
        marginHorizontal: 22,
        borderBottomWidth: 1,
        paddingBottom: 4,
    },
    heard: { marginTop: 10, marginHorizontal: 22, paddingTop: 7, borderTopWidth: 1, minHeight: 70 },
    heardText: { ...SERIF_ITALIC, fontSize: 14.5, lineHeight: 21 },
    heardLabel: {
        fontFamily: FONT.serifMedium,
        fontStyle: "normal",
        fontVariant: ["small-caps"],
        letterSpacing: 0.9,
        fontSize: 13,
    },
    cite: { textDecorationLine: "underline", textDecorationStyle: "dotted" },
    controls: { marginTop: 12, marginHorizontal: 22 },
    voiceRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    voices: { flex: 1, flexDirection: "row", justifyContent: "space-between" },
    voice: { width: 44, alignItems: "center", gap: 3 },
    initial: {
        width: 34,
        height: 34,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    initialText: { fontFamily: FONT.sansSemiBold, fontSize: 13 },
    planMark: {
        position: "absolute",
        right: -1,
        top: -1,
        width: 9,
        height: 9,
        borderRadius: 999,
        borderWidth: 1.5,
    },
    voiceName: { fontFamily: FONT.sansMedium, fontSize: 11 },
    note: { fontFamily: FONT.sans, fontSize: 12, lineHeight: 17, marginTop: 6 },
    speedRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 6,
        marginTop: 12,
    },
    speedLabel: { width: 50 },
    speedChip: { height: 30, paddingHorizontal: 10 },
    clock: {
        marginLeft: "auto",
        fontFamily: FONT.sansMedium,
        fontSize: 13,
        fontVariant: ["tabular-nums"],
    },
    toggleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
    },
    toggleText: { flex: 1, minWidth: 0 },
    toggleTitle: { fontFamily: FONT.sansMedium, fontSize: 15 },
    toggleNote: { fontFamily: FONT.sans, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
});
