import type { Document, Sentence } from "@readaloud/core/document";
import type { IngestJob } from "@readaloud/core/ingest";
import type { UtteranceTiming } from "@readaloud/core/narration";
import { canAddDocument, capabilities, effectiveState } from "@readaloud/core/plan";
import type { PlanState } from "@readaloud/core/purchases";
import { sectionSentences } from "@readaloud/core/reading-order";
import { isServiceError } from "@readaloud/core/service-error";
import { DEFAULT_SKIPS } from "@readaloud/core/skip";
import { texToSpeech } from "@readaloud/core/tex-speech";
import { Directory, Paths } from "expo-file-system";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Narrate, type RenderUtterance, type SystemVoice } from "../modules/narrate/narrate.ts";
import { narrateErrorMessage } from "../modules/narrate/narrate-error.ts";
import { backend } from "./backend.ts";
import { loadDocument } from "./document-files.ts";
import { useJob, useLibraryItems } from "./library.ts";
import { plainPath } from "./plain-path.ts";
import { trackJob } from "./sync.ts";
import type { Palette } from "./theme.ts";
import { usePalette } from "./use-palette.ts";

/**
 * Development builds only. Checks the merged pieces against each other without the reader:
 * narrates the first section of a paper in the library and compares the word events with the
 * document's sentences, adds an arXiv paper live, and shows what the current plan allows.
 */

const ROOT = new Directory(Paths.cache, "dev-checks");

/** What the current check expects, read by the event listeners as soon as playback starts. */
let expected: { ids: string[]; timings: UtteranceTiming[] } = { ids: [], timings: [] };

function expect(next: typeof expected): void {
    expected = next;
}

/** The spoken text with the default skips, until core's speech functions replace this. */
function spokenText(sentence: Sentence): string {
    if (sentence.spoken !== undefined) return sentence.spoken;
    return sentence.spans
        .map((span) => {
            switch (span.kind) {
                case "math":
                    return span.spoken ?? texToSpeech(span.tex);
                case "citation":
                case "footnoteMark":
                    return "";
                default:
                    return span.text;
            }
        })
        .join("")
        .replace(/\s+/g, " ")
        .trim();
}

function firstSectionUtterances(doc: Document): { title: string; utterances: RenderUtterance[] } {
    const section = doc.sections[0];
    if (section === undefined) return { title: "", utterances: [] };
    const order = sectionSentences(doc, section.id, DEFAULT_SKIPS);
    const utterances = order
        .map((entry, index) => {
            const next = order[index + 1];
            const pauseAfterMs =
                entry.sentence.role === "heading"
                    ? 800
                    : next?.blockId !== entry.blockId
                      ? 500
                      : 250;
            return { id: entry.sentenceId, text: spokenText(entry.sentence), pauseAfterMs };
        })
        .filter((utterance) => utterance.text.length > 0);
    return { title: `${section.number} ${section.title}`.trim(), utterances };
}

function pickVoice(voices: SystemVoice[]): SystemVoice | null {
    const rank = { premium: 2, enhanced: 1, default: 0 };
    const sorted = [...voices].sort((a, b) => rank[b.quality] - rank[a.quality]);
    return sorted.find((voice) => voice.language === "en-US") ?? sorted[0] ?? null;
}

function now(): number {
    return Date.now();
}

function errorText(error: unknown): string {
    if (isServiceError(error)) return error.message;
    return narrateErrorMessage(error);
}

type WordCheck = { heard: number; outOfRange: number; utterances: string[]; outOfOrder: number };

export function DevChecks() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const styles = makeStyles(palette);
    const items = useLibraryItems();
    const [note, setNote] = useState("Not run yet.");
    const [utterances, setUtterances] = useState<RenderUtterance[]>([]);
    const [timings, setTimings] = useState<UtteranceTiming[]>([]);
    const [current, setCurrent] = useState<{ id: string; word: number | null } | null>(null);
    const [check, setCheck] = useState<WordCheck>({
        heard: 0,
        outOfRange: 0,
        utterances: [],
        outOfOrder: 0,
    });
    const [state, setState] = useState("idle");

    const [ref, setRef] = useState("2401.04088");
    const [jobId, setJobId] = useState<string | null>(null);
    const [addNote, setAddNote] = useState("");
    const job = useJob(jobId ?? "");
    const [added, setAdded] = useState("");

    const [plan, setPlan] = useState<PlanState | null>(null);

    useEffect(() => {
        const subscription = Narrate.addListener("state", (event) =>
            setState(`${event.state} (${event.reason})`),
        );
        return () => {
            subscription.remove();
            Narrate.stop().catch(() => undefined);
        };
    }, []);

    useEffect(() => {
        const subscriptions = [
            Narrate.addListener("utterance", (event) => {
                setCurrent({ id: event.utteranceId, word: null });
                setCheck((previous) => {
                    const last = previous.utterances[previous.utterances.length - 1];
                    const inOrder =
                        last === undefined
                            ? expected.ids[0] === event.utteranceId
                            : expected.ids.indexOf(event.utteranceId) ===
                              expected.ids.indexOf(last) + 1;
                    return {
                        ...previous,
                        utterances: [...previous.utterances, event.utteranceId],
                        outOfOrder: previous.outOfOrder + (inOrder ? 0 : 1),
                    };
                });
            }),
            Narrate.addListener("word", (event) => {
                setCurrent({ id: event.utteranceId, word: event.wordIndex });
                const timing = expected.timings.find((t) => t.id === event.utteranceId);
                const inRange = timing !== undefined && event.wordIndex < timing.words.length;
                setCheck((previous) => ({
                    ...previous,
                    heard: previous.heard + 1,
                    outOfRange: previous.outOfRange + (inRange ? 0 : 1),
                }));
            }),
        ];
        return () => subscriptions.forEach((subscription) => subscription.remove());
    }, []);

    useEffect(() => {
        const refresh = () => {
            backend.purchases
                .entitlement()
                .then((entitlement) => setPlan(effectiveState(entitlement, Date.now())))
                .catch(() => setPlan(null));
        };
        refresh();
        return backend.purchases.onChange(refresh);
    }, []);

    useEffect(() => {
        if (job === null) return;
        if (job.state === "done" && job.documentId !== null) {
            loadDocument(job.documentId)
                .then((doc) =>
                    setAdded(
                        `${doc.title}: ${doc.sections.length} sections, ${doc.references.length} references.`,
                    ),
                )
                .catch((error: unknown) => setAdded(errorText(error)));
        }
    }, [job]);

    const narrate = async () => {
        const item = items[0];
        if (item === undefined) {
            setNote("The library is empty.");
            return;
        }
        await Narrate.stop();
        const doc = await loadDocument(item.id);
        const section = firstSectionUtterances(doc);
        const voice = pickVoice(await Narrate.listVoices());
        if (voice === null) {
            setNote("No English voice is installed.");
            return;
        }
        setNote(`Rendering ${section.utterances.length} sentences of ${section.title}.`);
        ROOT.create({ idempotent: true, intermediates: true });
        const started = now();
        const key = `${item.id}/first/${voice.identifier}/check`;
        const rendered = await Narrate.renderSection({
            key,
            directory: `${plainPath(ROOT.uri)}/${item.id}/${encodeURIComponent(voice.identifier)}`,
            voice: voice.identifier,
            utterances: section.utterances,
        });
        const seconds = (now() - started) / 1000;
        const ids = section.utterances.map((utterance) => utterance.id);
        const sameIds = rendered.utterances.map((timing) => timing.id).join() === ids.join();
        const badRanges = rendered.utterances.filter((timing) => {
            const text = section.utterances.find((u) => u.id === timing.id)?.text ?? "";
            return timing.words.some((word) => word.start + word.length > text.length);
        }).length;
        const noWords = rendered.utterances.filter((timing) => timing.words.length === 0).length;
        expect({ ids, timings: rendered.utterances });
        setUtterances(section.utterances);
        setTimings(rendered.utterances);
        setCheck({ heard: 0, outOfRange: 0, utterances: [], outOfOrder: 0 });
        setNote(
            `${item.title}, ${section.title}: ${rendered.utterances.length} of ${ids.length} sentences, ` +
                `${(rendered.durationMs / 1000).toFixed(1)} s of audio in ${seconds.toFixed(1)} s. ` +
                `Ids match: ${sameIds ? "yes" : "no"}. Word ranges outside the text: ${badRanges}. ` +
                `Sentences without words: ${noWords}. Voice: ${voice.name}.`,
        );
        await Narrate.load({
            queue: [
                {
                    key,
                    sectionId: doc.sections[0]?.id ?? "",
                    audioFile: rendered.audioFile,
                    utterances: rendered.utterances,
                    skip: [],
                    title: section.title,
                    sectionOffsetMs: 0,
                    sectionMs: rendered.durationMs,
                },
            ],
            start: { key, utteranceId: null },
            rate: 1,
            nowPlaying: { title: item.title, artist: item.byline, artworkFile: null },
            autoplay: true,
        });
    };

    const add = async () => {
        setAdded("");
        const started = await backend.ingest.start({ kind: "arxiv", ref: ref.trim() });
        trackJob(started);
        setJobId(started.id);
    };

    const jobLine =
        job === null
            ? addNote
            : `${job.state}: ${job.steps.map((step) => `${step.id} ${step.state}`).join(", ")}` +
              (job.error ? `. ${job.error.message}` : "");

    const run = (action: () => Promise<void>, onError: (text: string) => void) => () => {
        action().catch((error: unknown) => onError(errorText(error)));
    };

    const spoken = (id: string, text: string) => {
        const timing = timings.find((entry) => entry.id === id);
        const word =
            current?.id === id && current.word !== null ? timing?.words[current.word] : undefined;
        if (word === undefined) return text;
        return (
            <>
                {text.slice(0, word.start)}
                <Text style={styles.word}>{text.slice(word.start, word.start + word.length)}</Text>
                {text.slice(word.start + word.length)}
            </>
        );
    };

    const caps = plan === null ? null : capabilities(plan);
    const jobDone = (j: IngestJob | null) =>
        j !== null && j.state !== "running" && j.state !== "queued";

    return (
        <ScrollView
            style={styles.page}
            contentContainerStyle={{
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 32,
            }}
        >
            <View style={styles.row}>
                <Button label="Done" onPress={() => router.back()} styles={styles} />
            </View>
            <Text style={styles.title}>Merge checks</Text>

            <Text style={styles.heading}>Plan</Text>
            <Text style={styles.meta} testID="plan-state">
                {plan === null || caps === null
                    ? "Plan unknown."
                    : `Plan ${plan}. ${items.length} papers. Can add another: ${canAddDocument(plan, items.length) ? "yes" : "no"}. ` +
                      `Top speed ${caps.maxSpeed}x. Scanning: ${caps.scanning ? "yes" : "no"}. ` +
                      `Voices: ${caps.voices === "all" ? "all" : caps.voices.join(", ")}.`}
            </Text>

            <Text style={styles.heading}>Add from arXiv</Text>
            <TextInput
                value={ref}
                onChangeText={setRef}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                testID="arxiv-ref"
            />
            <View style={styles.row}>
                <Button
                    label={jobDone(job) || job === null ? "Add" : "Adding"}
                    onPress={run(add, setAddNote)}
                    styles={styles}
                />
            </View>
            <Text style={styles.meta} testID="add-note">
                {jobLine}
            </Text>
            <Text style={styles.meta} testID="add-result">
                {added}
            </Text>
            <Text style={styles.heading}>Narration</Text>
            <View style={styles.row}>
                <Button
                    label="Narrate the first section"
                    onPress={run(narrate, setNote)}
                    styles={styles}
                />
                <Button label="Stop" onPress={run(() => Narrate.stop(), setNote)} styles={styles} />
            </View>
            <Text style={styles.meta} testID="narration-note">
                {note}
            </Text>
            <Text style={styles.meta} testID="narration-events">
                {`${state}. Word events ${check.heard}, outside their sentence ${check.outOfRange}. ` +
                    `Sentences heard ${check.utterances.length}, out of order ${check.outOfOrder}.`}
            </Text>
            {utterances
                .filter((utterance) => utterance.id === current?.id)
                .map((utterance) => (
                    <Text key={utterance.id} style={styles.sentence}>
                        {spoken(utterance.id, utterance.text)}
                    </Text>
                ))}
        </ScrollView>
    );
}

function Button(props: {
    label: string;
    onPress: () => void;
    styles: ReturnType<typeof makeStyles>;
}) {
    return (
        <Pressable accessibilityRole="button" onPress={props.onPress} style={props.styles.button}>
            <Text style={props.styles.label}>{props.label}</Text>
        </Pressable>
    );
}

function makeStyles(palette: Palette) {
    return StyleSheet.create({
        page: { flex: 1, backgroundColor: palette.bg, paddingHorizontal: 16 },
        title: { fontSize: 28, color: palette.ink, marginTop: 12, marginBottom: 8 },
        heading: { fontSize: 20, color: palette.ink, marginTop: 20, marginBottom: 8 },
        meta: { fontSize: 13, color: palette.ink2, marginBottom: 4 },
        row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
        button: {
            borderWidth: 1,
            borderColor: palette.line2,
            borderRadius: 6,
            paddingHorizontal: 12,
            paddingVertical: 8,
        },
        label: { fontSize: 14, color: palette.ink },
        input: {
            borderWidth: 1,
            borderColor: palette.line2,
            borderRadius: 6,
            padding: 10,
            fontSize: 16,
            color: palette.ink,
        },
        sentence: { fontSize: 18, lineHeight: 26, color: palette.ink, marginTop: 8 },
        word: { textDecorationLine: "underline", color: palette.accent },
    });
}
