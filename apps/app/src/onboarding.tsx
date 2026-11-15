import type { SkipSettings } from "@readaloud/core/library-sync";
import { isServiceError } from "@readaloud/core/service-error";
import { skipsForTopics } from "@readaloud/core/skip";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, IconButton } from "./button.tsx";
import { Chip } from "./chip.tsx";
import { FONT } from "./fonts.ts";
import { Initial } from "./initial.tsx";
import { Group, OptionRow } from "./option-row.tsx";
import { Radio } from "./radio.tsx";
import { ReadingSample } from "./reading-sample.tsx";
import { signOut } from "./session.ts";
import { updateSettings, useSettings } from "./settings.ts";
import { SKIP_ROWS } from "./skip-rows.ts";
import { Toast, useToast } from "./toast.tsx";
import { Toggle } from "./toggle.tsx";
import { usePalette } from "./use-palette.ts";
import { playVoiceSample, useVoiceChoices } from "./voice-choices.ts";

const TOPICS: readonly { id: string; label: string }[] = [
    { id: "papers", label: "Research papers" },
    { id: "text", label: "Textbooks and lecture notes" },
    { id: "articles", label: "Technical articles" },
    { id: "news", label: "Email newsletters" },
    { id: "work", label: "Specs and reports" },
    { id: "books", label: "Books" },
];

const STEPS = 4;
const ONBOARDING_VOICES = 5;

/**
 * Welcome and the three questions, in one screen with the dots. Choices stay in memory until the
 * last step. A new account then goes to the paywall, which marks onboarding done when it closes.
 * `replay` is the introduction opened again from Settings: it saves on the last step and closes.
 */
export function Onboarding({
    replay = false,
    onClose,
}: {
    replay?: boolean;
    onClose?: () => void;
}) {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const settings = useSettings();
    const voices = useVoiceChoices();
    const toast = useToast();
    const [step, setStep] = useState(0);
    const [topics, setTopics] = useState<string[]>(() =>
        settings.topics.length > 0 ? settings.topics : ["papers"],
    );
    const [voiceId, setVoiceId] = useState(settings.voiceId);
    const [skip, setSkip] = useState<SkipSettings>(settings.skip);
    const [topicsChanged, setTopicsChanged] = useState(false);

    const finish = () => {
        if (replay) {
            onClose?.();
            return;
        }
        // navigate, not push: a second tap while the paywall slides up mustn't stack another one.
        router.navigate("/paywall");
    };

    const next = () => {
        if (step === 1 && topicsChanged) {
            setSkip(skipsForTopics(topics));
            setTopicsChanged(false);
        }
        if (step < STEPS - 1) {
            setStep(step + 1);
            return;
        }
        updateSettings({ topics, voiceId, skip });
        finish();
    };

    const toggleTopic = (id: string) => {
        setTopics((current) =>
            current.includes(id) ? current.filter((topic) => topic !== id) : [...current, id],
        );
        setTopicsChanged(true);
    };

    const chooseVoice = (id: string) => {
        setVoiceId(id);
        playVoiceSample(id).catch((error: unknown) => {
            toast.show(
                isServiceError(error) ? error.message : "The sample couldn't be played just now.",
            );
        });
    };

    return (
        <View
            style={[
                styles.page,
                { backgroundColor: palette.bg, paddingTop: replay ? 8 : insets.top },
            ]}
        >
            <View style={styles.topbar}>
                {step > 0 ? (
                    <IconButton icon="chevL" label="Back" onPress={() => setStep(step - 1)} />
                ) : (
                    <View style={styles.spacer} />
                )}
                <View style={styles.flex} />
                <Pressable accessibilityRole="button" hitSlop={8} onPress={finish}>
                    <Text style={[styles.skip, { color: palette.accent }]}>Skip</Text>
                </Pressable>
            </View>
            <View
                style={styles.dots}
                accessible
                accessibilityLabel={`Step ${step + 1} of ${STEPS}`}
            >
                {Array.from({ length: STEPS }, (_, i) => (
                    <View
                        key={i}
                        style={[
                            styles.dot,
                            { backgroundColor: i <= step ? palette.accent : palette.line },
                        ]}
                    />
                ))}
            </View>

            <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
                {step === 0 ? (
                    <>
                        <Heading>Listen to the papers you need to read</Heading>
                        <Lead>
                            Add a paper by its arXiv link, or paste its text. A natural voice reads
                            it while the sentence it&apos;s on stays marked in the text.
                        </Lead>
                        <View
                            style={[
                                styles.sample,
                                { borderTopColor: palette.line, borderBottomColor: palette.line },
                            ]}
                        >
                            <ReadingSample
                                settings={{ ...settings, highlight: "word" }}
                                size={17}
                            />
                        </View>
                        <Text style={[styles.lead, styles.note, { color: palette.ink3 }]}>
                            The citation is skipped. Equations are read in words.
                        </Text>
                    </>
                ) : null}

                {step === 1 ? (
                    <>
                        <Heading>What will you listen to?</Heading>
                        <Lead>
                            This sets what&apos;s skipped by default. Choose as many as you like.
                        </Lead>
                        <View style={styles.pick}>
                            {TOPICS.map((topic) => {
                                const on = topics.includes(topic.id);
                                return (
                                    <Chip
                                        key={topic.id}
                                        label={topic.label}
                                        size="large"
                                        selected={on}
                                        {...(on ? { icon: "check" as const } : {})}
                                        onPress={() => toggleTopic(topic.id)}
                                    />
                                );
                            })}
                        </View>
                    </>
                ) : null}

                {step === 2 ? (
                    <>
                        <Heading>Choose a voice</Heading>
                        <Lead>
                            Tap a voice to hear a sample. You can change it any time from the
                            player.
                        </Lead>
                        <Group style={styles.rows}>
                            {voices.slice(0, ONBOARDING_VOICES).map((voice, i) => (
                                <OptionRow
                                    key={voice.id}
                                    first={i === 0}
                                    title={voice.name}
                                    note={voice.accent}
                                    leading={<Initial name={voice.name} />}
                                    trailing={<Radio on={voiceId === voice.id} />}
                                    onPress={() => chooseVoice(voice.id)}
                                />
                            ))}
                        </Group>
                    </>
                ) : null}

                {step === 3 ? (
                    <>
                        <Heading>What should be skipped?</Heading>
                        <Lead>
                            Most people skip these in papers. The text stays on screen either way.
                        </Lead>
                        <Group style={styles.rows}>
                            {SKIP_ROWS.map((row, i) => (
                                <OptionRow
                                    key={row.key}
                                    first={i === 0}
                                    title={row.title}
                                    note={row.note}
                                    trailing={<Toggle on={skip[row.key]} />}
                                    onPress={() =>
                                        setSkip((current) => ({
                                            ...current,
                                            [row.key]: !current[row.key],
                                        }))
                                    }
                                />
                            ))}
                        </Group>
                    </>
                ) : null}
            </ScrollView>

            <View style={[styles.foot, { paddingBottom: insets.bottom + 6 }]}>
                <Button label="Continue" onPress={next} />
                {step === 0 && !replay ? (
                    <Button
                        kind="ghost"
                        label="I already have an account"
                        onPress={() => {
                            signOut({ discard: true }).catch(() => undefined);
                        }}
                    />
                ) : null}
            </View>
            <Toast state={toast} bottom={insets.bottom + 120} />
        </View>
    );
}

function Heading({ children }: { children: string }) {
    const palette = usePalette();
    return (
        <Text accessibilityRole="header" style={[styles.heading, { color: palette.ink }]}>
            {children}
        </Text>
    );
}

function Lead({ children }: { children: string }) {
    const palette = usePalette();
    return <Text style={[styles.lead, { color: palette.ink2 }]}>{children}</Text>;
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    flex: { flex: 1 },
    topbar: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 40,
        paddingHorizontal: 12,
        paddingTop: 4,
    },
    spacer: { width: 40 },
    skip: { fontFamily: FONT.sansMedium, fontSize: 13.5, paddingHorizontal: 10 },
    dots: { flexDirection: "row", gap: 6, paddingTop: 6, paddingHorizontal: 22 },
    dot: { flex: 1, height: 3, borderRadius: 2 },
    body: { paddingBottom: 24 },
    heading: {
        fontFamily: FONT.serifMedium,
        fontSize: 32,
        lineHeight: 36,
        letterSpacing: -0.3,
        marginTop: 30,
        marginHorizontal: 22,
        marginBottom: 10,
    },
    lead: { fontFamily: FONT.sans, fontSize: 15.5, lineHeight: 23, marginHorizontal: 22 },
    note: { fontSize: 13, lineHeight: 19, marginTop: 12 },
    sample: {
        marginTop: 24,
        marginHorizontal: 22,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
    },
    pick: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 24, marginHorizontal: 22 },
    rows: { marginTop: 20 },
    foot: { paddingTop: 12, paddingHorizontal: 22, gap: 4 },
});
