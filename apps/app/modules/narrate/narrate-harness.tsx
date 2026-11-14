import { Directory, Paths } from "expo-file-system";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "../../src/use-palette.ts";
import type { Palette } from "../../src/theme.ts";
import {
    Narrate,
    type PlayerState,
    type RenderedSection,
    type RenderUtterance,
    type SystemVoice,
} from "./narrate.ts";
import { narrateErrorCode, narrateErrorMessage } from "./narrate-error.ts";

/**
 * Development builds only. Renders a two-section sample with the best English voice, plays it
 * as a queue and shows the word being spoken, so rendering, rates, steps, skips, the lock screen
 * and interruptions can be tried without the reader. Files go in `Caches/narrate-harness/`.
 */

type SampleSection = { id: string; title: string; utterances: RenderUtterance[] };

const SAMPLE: SampleSection[] = [
    {
        id: "S1",
        title: "1 Introduction",
        utterances: [
            { id: "S1.H", text: "Section 1, Introduction.", pauseAfterMs: 800 },
            {
                id: "S1.B1.1",
                text: "Attention over long documents grows with the square of their length.",
                pauseAfterMs: 250,
            },
            {
                id: "S1.B1.2",
                text: "Each query attends only to the blocks a router selects.",
                pauseAfterMs: 250,
            },
            {
                id: "S1.B1.3",
                text: "This keeps the cost close to linear while the quality holds.",
                pauseAfterMs: 500,
            },
        ],
    },
    {
        id: "S2",
        title: "2 Method",
        utterances: [
            { id: "S2.H", text: "Section 2, Method.", pauseAfterMs: 800 },
            {
                id: "S2.B1.1",
                text: "The router scores every block with a single linear layer.",
                pauseAfterMs: 250,
            },
            {
                id: "S2.B2.C1",
                text: "Figure 1. Routed attention over eight blocks.",
                pauseAfterMs: 250,
            },
            {
                id: "S2.B3.1",
                text: "Softmax of Q K sub b transpose, over the square root of d, times V sub b.",
                pauseAfterMs: 500,
            },
        ],
    },
];

const CAPTIONS = ["S2.B2.C1"];
const RATES = [0.5, 1, 1.5, 2, 3, 4];
const ROOT = new Directory(Paths.cache, "narrate-harness");

function plainPath(uri: string): string {
    return decodeURIComponent(uri.replace(/^file:\/\//, "")).replace(/\/$/, "");
}

function pickVoice(voices: SystemVoice[]): SystemVoice | null {
    const rank = { premium: 2, enhanced: 1, default: 0 };
    const sorted = [...voices].sort((a, b) => rank[b.quality] - rank[a.quality]);
    return sorted.find((voice) => voice.language === "en-US") ?? sorted[0] ?? null;
}

function message(error: unknown): string {
    return narrateErrorCode(error) === null && error instanceof Error
        ? error.message
        : narrateErrorMessage(error);
}

async function renderSample(
    voice: SystemVoice,
): Promise<{ results: RenderedSection[]; seconds: number }> {
    ROOT.create({ idempotent: true, intermediates: true });
    const started = Date.now();
    const results: RenderedSection[] = [];
    for (const section of SAMPLE) {
        results.push(
            await Narrate.renderSection({
                key: `harness/${section.id}/${voice.identifier}/1`,
                directory: `${plainPath(ROOT.uri)}/${section.id}/${encodeURIComponent(voice.identifier)}`,
                voice: voice.identifier,
                utterances: section.utterances,
            }),
        );
    }
    return { results, seconds: (Date.now() - started) / 1000 };
}

/** A missing voice, a cancelled render and a seek outside the queue, each with its error code. */
async function errorChecks(voice: SystemVoice): Promise<string[]> {
    const outcome = async (name: string, run: () => Promise<unknown>) => {
        try {
            await run();
            return `${name}: no error`;
        } catch (error) {
            return `${name}: ${narrateErrorCode(error) ?? "unknown"}, ${narrateErrorMessage(error)}`;
        }
    };
    const directory = `${plainPath(ROOT.uri)}/checks`;
    const long = Array.from({ length: 60 }, (_, index) => ({
        id: `L.${index}`,
        text: "Each query attends only to the blocks a router selects.",
        pauseAfterMs: 250,
    }));
    const missing = await outcome("missing voice", () =>
        Narrate.renderSection({
            key: "checks/missing",
            directory: `${directory}/missing`,
            voice: "no.such.voice",
            utterances: long.slice(0, 1),
        }),
    );
    const rendering = outcome("cancelled render", () =>
        Narrate.renderSection({
            key: "checks/long",
            directory: `${directory}/long`,
            voice: voice.identifier,
            utterances: long,
        }),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    await Narrate.cancelRender("checks/long");
    const cancelled = await rendering;
    const seek = await outcome("seek outside the queue", () =>
        Narrate.seek({ key: "checks/none", utteranceId: "S1.H" }),
    );
    const folder = new Directory(directory, "long").exists ? "left behind" : "removed";
    return [missing, cancelled, `cancelled folder ${folder}`, seek];
}

export function NarrateHarness() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const styles = makeStyles(palette);
    const [voices, setVoices] = useState<SystemVoice[]>([]);
    const [rendered, setRendered] = useState<RenderedSection[]>([]);
    const [renderNote, setRenderNote] = useState("Not rendered yet.");
    const [state, setState] = useState<PlayerState>("idle");
    const [rate, setRate] = useState(1);
    const [skipCaptions, setSkipCaptions] = useState(true);
    const [current, setCurrent] = useState<{ key: string; utteranceId: string } | null>(null);
    const [word, setWord] = useState<number | null>(null);
    const [position, setPosition] = useState("");
    const [log, setLog] = useState<string[]>([]);

    const note = (line: string) => setLog((lines) => [line, ...lines].slice(0, 12));

    useEffect(() => {
        Narrate.listVoices()
            .then(setVoices)
            .catch((error: unknown) => note(`Voices: ${message(error)}`));
        const subscriptions = [
            Narrate.addListener("renderProgress", (event) =>
                setRenderNote(
                    `Rendering ${event.key.split("/")[1]}: ${Math.round(event.fraction * 100)}%`,
                ),
            ),
            Narrate.addListener("state", (event) => {
                setState(event.state);
                note(`state ${event.state} (${event.reason})`);
            }),
            Narrate.addListener("utterance", (event) => {
                setCurrent({ key: event.key, utteranceId: event.utteranceId });
                setWord(null);
                note(`sentence ${event.utteranceId}`);
            }),
            Narrate.addListener("word", (event) => setWord(event.wordIndex)),
            Narrate.addListener("progress", (event) =>
                setPosition(
                    `${(event.positionMs / 1000).toFixed(1)} of ${(event.durationMs / 1000).toFixed(1)} s`,
                ),
            ),
            Narrate.addListener("itemChange", (event) => note(`section ${event.sectionId}`)),
            Narrate.addListener("remote", (event) =>
                note(
                    `remote ${event.command}${event.value === undefined ? "" : ` ${event.value}`}`,
                ),
            ),
            Narrate.addListener("interruption", (event) =>
                note(`interruption ${event.phase}, resume ${event.willResume ? "yes" : "no"}`),
            ),
            Narrate.addListener("route", (event) => note(`route ${event.reason}: ${event.output}`)),
            Narrate.addListener("error", (event) => note(`error: ${event.message}`)),
        ];
        return () => {
            subscriptions.forEach((subscription) => subscription.remove());
            Narrate.stop().catch(() => undefined);
        };
    }, []);

    const voice = pickVoice(voices);

    const render = async () => {
        if (!voice) {
            setRenderNote("No English voice is installed.");
            return;
        }
        try {
            const { results, seconds } = await renderSample(voice);
            setRendered(results);
            const audio = results.reduce((sum, result) => sum + result.durationMs, 0);
            setRenderNote(
                `Rendered ${(audio / 1000).toFixed(1)} s of audio in ${seconds.toFixed(1)} s.`,
            );
        } catch (error) {
            setRenderNote(message(error));
        }
    };

    const load = async (autoplay: boolean) => {
        const [first, ...rest] = rendered;
        if (!first) {
            note("Render first.");
            return;
        }
        const item = (result: RenderedSection, index: number) => ({
            key: result.key,
            sectionId: SAMPLE[index]?.id ?? "",
            audioFile: result.audioFile,
            utterances: result.utterances,
            skip: skipCaptions ? CAPTIONS : [],
            title: SAMPLE[index]?.title ?? "",
            sectionOffsetMs: 0,
            sectionMs: result.durationMs,
        });
        try {
            await Narrate.load({
                queue: [item(first, 0)],
                start: { key: first.key, utteranceId: null },
                rate,
                nowPlaying: {
                    title: "Routed Attention for Long Documents",
                    artist: "Narration check",
                    artworkFile: null,
                },
                autoplay,
            });
            // Appended separately to exercise adding to a queue that's already playing.
            await Narrate.append(rest.map((result, index) => item(result, index + 1)));
        } catch (error) {
            note(message(error));
        }
    };

    const run = (action: () => Promise<void>) => () => {
        action().catch((error: unknown) => note(message(error)));
    };

    const toggleCaptions = () => {
        const next = !skipCaptions;
        setSkipCaptions(next);
        const method = rendered[1];
        if (method) {
            Narrate.setSkips(method.key, next ? CAPTIONS : []).catch((error: unknown) =>
                note(message(error)),
            );
        }
    };

    const changeRate = (next: number) => {
        setRate(next);
        Narrate.setRate(next).catch((error: unknown) => note(message(error)));
    };

    const checkErrors = async () => {
        if (!voice) {
            note("No English voice is installed.");
            return;
        }
        (await errorChecks(voice)).forEach(note);
    };

    const playSample = async () => {
        const first = rendered[0];
        if (!first) {
            note("Render first.");
            return;
        }
        await Narrate.playSample(first.audioFile);
    };

    const sectionIndex = rendered.findIndex((result) => result.key === current?.key);
    const section = SAMPLE[sectionIndex >= 0 ? sectionIndex : 0];
    const timings = rendered[sectionIndex >= 0 ? sectionIndex : 0]?.utterances ?? [];

    return (
        <ScrollView
            style={styles.page}
            contentContainerStyle={{
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 32,
            }}
        >
            <Text style={styles.title}>Narration check</Text>
            <Text style={styles.meta}>
                {voice
                    ? `${voice.name}, ${voice.language}, ${voice.quality}. ${voices.length} English voices installed.`
                    : "Looking for voices."}
            </Text>
            <Text style={styles.meta}>{renderNote}</Text>

            <View style={styles.row}>
                <Button label="Render" onPress={run(render)} styles={styles} />
                <Button label="Load" onPress={run(() => load(false))} styles={styles} />
                <Button label="Load and play" onPress={run(() => load(true))} styles={styles} />
            </View>
            <View style={styles.row}>
                <Button
                    label="Back"
                    onPress={run(() => Narrate.step("sentence", -1))}
                    styles={styles}
                />
                <Button
                    label={state === "playing" ? "Pause" : "Play"}
                    onPress={run(() => (state === "playing" ? Narrate.pause() : Narrate.play()))}
                    styles={styles}
                />
                <Button
                    label="Next"
                    onPress={run(() => Narrate.step("sentence", 1))}
                    styles={styles}
                />
                <Button
                    label="Section"
                    onPress={run(() => Narrate.step("section", 1))}
                    styles={styles}
                />
            </View>
            <View style={styles.row}>
                {RATES.map((value) => (
                    <Button
                        key={value}
                        label={`${value}x`}
                        selected={value === rate}
                        onPress={() => changeRate(value)}
                        styles={styles}
                    />
                ))}
            </View>
            <View style={styles.row}>
                <Button
                    label={skipCaptions ? "Captions skipped" : "Captions read"}
                    onPress={toggleCaptions}
                    styles={styles}
                />
                <Button label="Sample" onPress={run(playSample)} styles={styles} />
                <Button label="Stop" onPress={run(() => Narrate.stop())} styles={styles} />
                <Button label="Errors" onPress={run(checkErrors)} styles={styles} />
            </View>

            <Text style={styles.meta}>
                {state}
                {position ? `, ${position}` : ""}
            </Text>

            <Text style={styles.heading}>{section?.title}</Text>
            {section?.utterances.map((utterance) => {
                const isCurrent = utterance.id === current?.utteranceId;
                const timing = timings.find((entry) => entry.id === utterance.id);
                const spoken = isCurrent && word !== null ? timing?.words[word] : undefined;
                const skipped = skipCaptions && CAPTIONS.includes(utterance.id);
                return (
                    <Text
                        key={utterance.id}
                        style={[
                            styles.sentence,
                            isCurrent && styles.current,
                            skipped && styles.skipped,
                        ]}
                    >
                        {spoken ? (
                            <>
                                {utterance.text.slice(0, spoken.start)}
                                <Text style={styles.word}>
                                    {utterance.text.slice(
                                        spoken.start,
                                        spoken.start + spoken.length,
                                    )}
                                </Text>
                                {utterance.text.slice(spoken.start + spoken.length)}
                            </>
                        ) : (
                            utterance.text
                        )}
                    </Text>
                );
            })}

            <Text style={styles.heading}>Events</Text>
            {log.map((line, index) => (
                <Text key={`${index}-${line}`} style={styles.meta}>
                    {line}
                </Text>
            ))}
        </ScrollView>
    );
}

function Button(props: {
    label: string;
    onPress: () => void;
    selected?: boolean;
    styles: ReturnType<typeof makeStyles>;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            onPress={props.onPress}
            style={[props.styles.button, props.selected === true && props.styles.selected]}
        >
            <Text
                style={[props.styles.label, props.selected === true && props.styles.selectedLabel]}
            >
                {props.label}
            </Text>
        </Pressable>
    );
}

function makeStyles(palette: Palette) {
    return StyleSheet.create({
        page: { flex: 1, backgroundColor: palette.bg, paddingHorizontal: 16 },
        title: { fontSize: 28, color: palette.ink, marginBottom: 8 },
        heading: { fontSize: 20, color: palette.ink, marginTop: 20, marginBottom: 8 },
        meta: { fontSize: 13, color: palette.ink2, marginBottom: 4 },
        row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
        button: {
            borderWidth: 1,
            borderColor: palette.line2,
            borderRadius: 6,
            paddingHorizontal: 12,
            paddingVertical: 8,
        },
        selected: { backgroundColor: palette.fill, borderColor: palette.fill },
        label: { fontSize: 14, color: palette.ink },
        selectedLabel: { color: palette.onAccent },
        sentence: { fontSize: 18, lineHeight: 26, color: palette.ink, marginBottom: 6 },
        current: { backgroundColor: palette.wash },
        skipped: { color: palette.skip },
        word: { textDecorationLine: "underline", color: palette.accent },
    });
}
