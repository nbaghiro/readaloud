import { isServiceError } from "@readaloud/core/service-error";
import type { Voice } from "@readaloud/core/voices";
import { router } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { backend } from "./backend.ts";
import { FONT } from "./fonts.ts";
import { networkFlags, setNetworkFlags, subscribeNetworkFlags } from "./network-flags.ts";
import { Group, OptionRow } from "./option-row.tsx";
import { SectionLabel } from "./section-label.tsx";
import { Toggle } from "./toggle.tsx";
import { TopBar } from "./top-bar.tsx";
import { Masthead } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * Development builds only: network conditions, the narration cache, the merge checks and which
 * system voice each voice slot uses.
 */

function message(error: unknown): string {
    return isServiceError(error) ? error.message : "Something went wrong. Please try again.";
}

function megabytes(bytes: number): string {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function DevTools() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const flags = useSyncExternalStore(subscribeNetworkFlags, networkFlags);
    const [cache, setCache] = useState<string>("…");
    const [voices, setVoices] = useState<Voice[] | string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(() => {
        backend.narration.stats().then(
            (stats) => setCache(`${stats.sections} sections, ${megabytes(stats.bytes)}`),
            (caught: unknown) => setCache(message(caught)),
        );
        backend.voices.list().then(setVoices, (caught: unknown) => setVoices(message(caught)));
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    const run = async (key: string, work: () => Promise<unknown>) => {
        setBusy(key);
        setError(null);
        try {
            await work();
            refresh();
        } catch (caught) {
            setError(message(caught));
        } finally {
            setBusy(null);
        }
    };

    return (
        <View style={[styles.page, { backgroundColor: palette.bg, paddingTop: insets.top }]}>
            <TopBar
                right={
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.back()}>
                        <Text style={[styles.done, { color: palette.accent }]}>Done</Text>
                    </Pressable>
                }
            />
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
                <Masthead title="Developer tools" left="development builds" right="only" />
                {error !== null ? (
                    <Text
                        style={[
                            styles.error,
                            { color: palette.ink, borderLeftColor: palette.accent },
                        ]}
                    >
                        {error}
                    </Text>
                ) : null}

                <SectionLabel title="Network" />
                <Group>
                    <OptionRow
                        first
                        title="Simulate offline"
                        note="Every service call fails as it would without a connection"
                        trailing={<Toggle on={flags.offline} />}
                        onPress={() => setNetworkFlags({ offline: !flags.offline })}
                    />
                    <OptionRow
                        title="Slow network"
                        note="Service calls take 1.5 to 3 seconds"
                        trailing={<Toggle on={flags.slow} />}
                        onPress={() => setNetworkFlags({ slow: !flags.slow })}
                    />
                </Group>

                <SectionLabel title="Data" />
                <Group>
                    <OptionRow
                        first
                        title="Clear narration cache"
                        note={cache}
                        trailing={busy === "cache" ? <ActivityIndicator /> : null}
                        onPress={() => {
                            run("cache", () => backend.narration.clear()).catch(() => undefined);
                        }}
                    />
                    <OptionRow
                        title="Narration check"
                        note="Renders and plays a sample with the best English voice"
                        chevron
                        onPress={() => router.push("/dev/narrate")}
                    />
                    <OptionRow
                        title="Merge checks"
                        note="Narrates a paper, adds one from arXiv, shows the plan's limits"
                        chevron
                        onPress={() => router.push("/dev/checks")}
                    />
                </Group>

                <SectionLabel title="Voices" />
                <Group>
                    {typeof voices === "string" || voices === null ? (
                        <Text style={[styles.detail, { color: palette.ink3 }]}>
                            {voices ?? "…"}
                        </Text>
                    ) : (
                        voices.map((voice, i) => (
                            <OptionRow
                                key={voice.id}
                                first={i === 0}
                                title={voice.name}
                                note={
                                    voice.available
                                        ? `${voice.accent} · ${voice.quality} · ${voice.engineVoiceId ?? ""}`
                                        : "No voice installed"
                                }
                            />
                        ))
                    )}
                </Group>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    done: { fontFamily: FONT.sansMedium, fontSize: 15, paddingHorizontal: 10 },
    error: {
        fontFamily: FONT.sans,
        fontSize: 13.5,
        lineHeight: 19,
        marginHorizontal: 22,
        marginTop: 14,
        paddingLeft: 10,
        borderLeftWidth: 2,
    },
    detail: { fontFamily: FONT.sans, fontSize: 12.5 },
});
