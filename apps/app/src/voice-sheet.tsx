import { canUseVoice } from "@readaloud/core/plan";
import { isServiceError } from "@readaloud/core/service-error";
import type { Voice } from "@readaloud/core/voices";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Narrate } from "../modules/narrate/narrate.ts";
import { backend } from "./backend.ts";
import { Chip } from "./chip.tsx";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { usePlanState } from "./plan-status.ts";
import { Radio } from "./radio.tsx";
import { updateSettings, useSettings } from "./settings.ts";
import { SheetPage } from "./sheet-page.tsx";
import { Toast, useToast } from "./toast.tsx";
import { CHROME_SCALE } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/** Six voices across accents, shown by initial, with a sample of each. */
export function VoiceSheet() {
    const palette = usePalette();
    const settings = useSettings();
    const plan = usePlanState();
    const toast = useToast();
    const [voices, setVoices] = useState<Voice[] | null>(null);
    const [filter, setFilter] = useState("All");

    useEffect(() => {
        let live = true;
        backend.voices.list().then(
            (list) => {
                if (live) setVoices(list);
            },
            () => {
                if (live) setVoices([]);
            },
        );
        return () => {
            live = false;
            Narrate.stopSample().catch(() => undefined);
        };
    }, []);

    const locales = ["All", ...new Set((voices ?? []).map((voice) => voice.locale))];
    const shown = (voices ?? []).filter((voice) => filter === "All" || voice.locale === filter);

    const sample = (voice: Voice) => {
        toast.show(`Playing a sample of ${voice.name}`);
        backend.voices
            .sample(voice.id)
            .then((result) => Narrate.playSample(result.audioFile))
            .catch((error: unknown) =>
                toast.show(
                    isServiceError(error) ? error.message : "The sample couldn't be played.",
                ),
            );
    };

    const choose = (voice: Voice) => {
        if (!voice.available) return;
        if (plan !== null && !canUseVoice(plan, voice.id)) {
            router.push("/paywall");
            return;
        }
        updateSettings({ voiceId: voice.id });
        router.back();
    };

    return (
        <View>
            <SheetPage
                title="Voice"
                subtitle="Tap the play button to hear a sample."
                // The native sheet takes the first scroll view it finds as its own and pins it to
                // the top; the page's own vertical one keeps the chip row in its place.
                scroll
            >
                <View style={styles.chipStrip}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chips}
                    >
                        {locales.map((locale) => (
                            <Chip
                                key={locale}
                                label={locale}
                                selected={filter === locale}
                                onPress={() => setFilter(locale)}
                            />
                        ))}
                    </ScrollView>
                </View>
                {shown.map((voice, index) => {
                    const locked = plan !== null && !canUseVoice(plan, voice.id);
                    const note = voice.available
                        ? `${voice.accent}${locked ? " · with a plan" : ""}`
                        : "Download more voices in Settings, Accessibility, Spoken Content.";
                    return (
                        <Pressable
                            key={voice.id}
                            accessibilityRole="radio"
                            accessibilityLabel={`${voice.name}, ${note}`}
                            accessibilityState={{
                                selected: settings.voiceId === voice.id,
                                disabled: !voice.available,
                            }}
                            accessibilityActions={
                                voice.available ? [{ name: "sample", label: "Play a sample" }] : []
                            }
                            onAccessibilityAction={() => sample(voice)}
                            onPress={() => choose(voice)}
                            style={[
                                styles.row,
                                index > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                            ]}
                        >
                            <View style={[styles.initial, { backgroundColor: palette.wash }]}>
                                <Text
                                    maxFontSizeMultiplier={CHROME_SCALE}
                                    style={[styles.initialText, { color: palette.accent }]}
                                >
                                    {voice.name.slice(0, 1)}
                                </Text>
                            </View>
                            <View style={styles.text}>
                                <Text
                                    style={[
                                        styles.name,
                                        { color: voice.available ? palette.ink : palette.ink3 },
                                    ]}
                                >
                                    {voice.name}
                                </Text>
                                <Text style={[styles.note, { color: palette.ink3 }]}>{note}</Text>
                            </View>
                            {voice.available ? (
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Play a sample of ${voice.name}`}
                                    hitSlop={6}
                                    onPress={() => sample(voice)}
                                    style={({ pressed }) => [
                                        styles.sample,
                                        { borderColor: palette.line2, opacity: pressed ? 0.6 : 1 },
                                    ]}
                                >
                                    <Icon name="play" color={palette.ink} size={ICON_SIZE.small} />
                                </Pressable>
                            ) : null}
                            <View style={styles.radio}>
                                <Radio on={settings.voiceId === voice.id} />
                            </View>
                        </Pressable>
                    );
                })}
            </SheetPage>
            <Toast state={toast} bottom={24} />
        </View>
    );
}

const styles = StyleSheet.create({
    // One row that runs to the sheet's edges, as on Discover.
    chipStrip: { height: 32, marginHorizontal: -22, marginTop: 12, marginBottom: 8 },
    chips: { gap: 8, paddingHorizontal: 22 },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
    initial: {
        width: 32,
        height: 32,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
    },
    initialText: { fontFamily: FONT.sansSemiBold, fontSize: 13 },
    text: { flex: 1, minWidth: 0 },
    name: { fontFamily: FONT.sansMedium, fontSize: 15 },
    note: { fontFamily: FONT.sans, fontSize: 12.5, marginTop: 1 },
    sample: {
        width: 32,
        height: 32,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    radio: { marginLeft: 6 },
});
