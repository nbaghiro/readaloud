import { parseArxivId } from "@readaloud/arxiv/arxiv-id";
import { fieldsPhrase } from "@readaloud/core/fields";
import { firstPapers, SAMPLE_ARXIV_ID } from "@readaloud/core/first-papers";
import { readingOrder } from "@readaloud/core/reading-order";
import { isServiceError } from "@readaloud/core/service-error";
import { DEFAULT_SKIPS } from "@readaloud/core/skip";
import { router } from "expo-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addArxivPaper } from "./arxiv-add.ts";
import { Button, IconButton } from "./button.tsx";
import { FieldGrid } from "./field-grid.tsx";
import { FirstPaperList } from "./first-paper.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { HearAPage, SAMPLE_SPEEDS, type SampleChoice } from "./hear-a-page.tsx";
import { libraryItems, progressFor, saveProgress, useJob } from "./library.ts";
import { ONBOARDING_SAMPLE } from "./onboarding-sample.ts";
import { usePlanState } from "./plan-status.ts";
import { closePlayback, playingSample } from "./playback.ts";
import { signOut } from "./session.ts";
import { updateSettings, useSettings } from "./settings.ts";
import { SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const NOT_ARXIV = "That doesn't look like an arXiv link or ID.";
const NOT_ADDED = "The paper couldn't be added. Check your connection and try again.";

type Step = "hear" | "fields" | "pick";

const SAMPLE_START = readingOrder(ONBOARDING_SAMPLE, {}, DEFAULT_SKIPS).map((entry) => ({
    sectionId: entry.sectionId,
    blockId: entry.blockId,
    sentenceId: entry.sentenceId,
}))[0];

/**
 * Three steps: hear a real page and set the voice, speed and citation skipping on it, choose
 * fields, then pick a first paper or paste an arXiv link. The paper is added before the plan
 * shows, and the plan opens it playing. Choices stay in memory until the last step. `replay` is
 * the introduction opened again from Settings: it has the first two steps, saves on the second
 * and closes.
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
    const plan = usePlanState() ?? "free";
    const steps: Step[] = replay ? ["hear", "fields"] : ["hear", "fields", "pick"];
    const [index, setIndex] = useState(0);
    const step = steps[index] ?? "hear";
    const [choice, setChoice] = useState<SampleChoice>(() => ({
        voiceId: settings.voiceId,
        speed: (SAMPLE_SPEEDS as readonly number[]).includes(settings.speed) ? settings.speed : 1,
        citations: settings.skip.citations,
    }));
    const [fields, setFields] = useState<string[]>(settings.fields);
    const papers = useMemo(() => firstPapers(fields), [fields]);
    const [picked, setPicked] = useState<string | null>(SAMPLE_ARXIV_ID);
    const [link, setLink] = useState("");
    const [adding, setAdding] = useState<{
        jobId: string;
        title: string | null;
        arxivId: string;
    } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const job = useJob(adding?.jobId ?? "");

    const save = () => {
        updateSettings({
            voiceId: choice.voiceId,
            speed: choice.speed,
            skip: { ...settings.skip, citations: choice.citations },
            fields,
        });
    };

    const toPlan = (paper?: { id: string; title: string; arxivId: string }) => {
        if (playingSample()) closePlayback();
        // The sample's own paper carries on from the page that was heard.
        if (paper?.arxivId === SAMPLE_ARXIV_ID && progressFor(paper.id) === null) {
            saveProgress(paper.id, { at: SAMPLE_START ?? null });
        }
        // navigate, not push: a second tap while the paywall slides up mustn't stack another one.
        router.navigate(
            paper === undefined
                ? "/paywall"
                : { pathname: "/paywall", params: { paper: paper.id, title: paper.title } },
        );
    };

    const jobEnded = job !== null && job.state !== "queued" && job.state !== "running";
    const busy = adding !== null && !jobEnded;
    const shown =
        error ??
        (adding !== null && jobEnded && job?.state !== "done"
            ? (job?.error?.message ?? NOT_ADDED)
            : null);

    useEffect(() => {
        if (adding === null || job?.state !== "done" || job.documentId === null) return;
        const item = libraryItems().find((candidate) => candidate.id === job.documentId);
        toPlan({
            id: job.documentId,
            title: item?.title ?? adding.title ?? "",
            arxivId: adding.arxivId,
        });
        // Only the job finishing moves on.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.state]);

    const startListening = async () => {
        setError(null);
        setAdding(null);
        const ref = picked ?? link.trim();
        const id = parseArxivId(ref);
        if (id === null) {
            setError(NOT_ARXIV);
            return;
        }
        save();
        const title = papers.find((paper) => paper.arxivId === picked)?.title ?? null;
        const existing = libraryItems().find((item) => item.arxivId === id.id);
        if (existing !== undefined) {
            toPlan({ id: existing.id, title: existing.title, arxivId: id.id });
            return;
        }
        try {
            const started = await addArxivPaper(ref);
            setAdding({ jobId: started.id, title, arxivId: id.id });
        } catch (caught) {
            if (isServiceError(caught, "plan_limit")) toPlan();
            else setError(isServiceError(caught) ? caught.message : NOT_ADDED);
        }
    };

    const skip = () => {
        if (replay) {
            onClose?.();
            return;
        }
        toPlan();
    };

    const next = () => {
        if (index < steps.length - 1) {
            setIndex(index + 1);
            return;
        }
        save();
        onClose?.();
    };

    const toggleField = (id: string) => {
        setFields((current) =>
            current.includes(id) ? current.filter((field) => field !== id) : [...current, id],
        );
        setPicked((current) => current ?? SAMPLE_ARXIV_ID);
    };

    const phrase = fieldsPhrase(fields);
    const fieldsLabel =
        replay && index === steps.length - 1
            ? "Done"
            : fields.length === 0
              ? "Continue"
              : `Continue with ${fields.length} ${fields.length === 1 ? "field" : "fields"}`;

    return (
        <View
            style={[
                styles.page,
                { backgroundColor: palette.bg, paddingTop: replay ? 8 : insets.top },
            ]}
        >
            <View style={styles.topbar}>
                {index > 0 ? (
                    <IconButton
                        icon="chevL"
                        label="Back"
                        color={palette.accent}
                        onPress={() => setIndex(index - 1)}
                    />
                ) : (
                    <View style={styles.spacer} />
                )}
                <SmallCaps
                    size={13}
                    color={palette.ink3}
                    style={styles.count}
                    maxFontSizeMultiplier={1.3}
                >
                    {`step ${index + 1} of ${steps.length}`}
                </SmallCaps>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={skip}>
                    <Text style={[styles.skip, { color: palette.accent }]}>Skip</Text>
                </Pressable>
            </View>
            <View
                style={styles.progress}
                accessible
                accessibilityLabel={`Step ${index + 1} of ${steps.length}`}
            >
                {steps.map((name, i) => (
                    <View
                        key={name}
                        style={[
                            styles.bar,
                            { backgroundColor: i <= index ? palette.accent : palette.line },
                        ]}
                    />
                ))}
            </View>

            <ScrollView
                style={styles.flex}
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
            >
                {step === "hear" ? (
                    <>
                        <Heading>Hear how a paper sounds</Heading>
                        <Lead>
                            The opening of{" "}
                            <Text style={SERIF_ITALIC}>Attention Is All You Need</Text>. Press play,
                            then try another voice or speed.
                        </Lead>
                        <HearAPage choice={choice} onChange={setChoice} plan={plan} />
                    </>
                ) : null}

                {step === "fields" ? (
                    <>
                        <Heading>Which fields do you read?</Heading>
                        <Lead>
                            {replay
                                ? "Discover shows new papers from these. Choose any number."
                                : "Discover shows new papers from these, and the next step offers a first paper from them. Choose any number."}
                        </Lead>
                        <FieldGrid chosen={fields} onToggle={toggleField} />
                    </>
                ) : null}

                {step === "pick" ? (
                    <>
                        <Heading>Pick your first paper</Heading>
                        <Lead>
                            {phrase === ""
                                ? "Well-known papers to start with. It goes into your library and starts playing."
                                : `From ${phrase}. It goes into your library and starts playing.`}
                        </Lead>
                        <FirstPaperList
                            papers={papers}
                            picked={picked}
                            onPick={(arxivId) => {
                                setPicked(arxivId);
                                setError(null);
                                setAdding(null);
                            }}
                            link={link}
                            onLink={(text) => {
                                setLink(text);
                                setError(null);
                                setAdding(null);
                                setPicked(text.trim() === "" ? SAMPLE_ARXIV_ID : null);
                            }}
                            onSubmit={() => {
                                startListening().catch(() => undefined);
                            }}
                            sampleId={SAMPLE_ARXIV_ID}
                        />
                        {shown !== null ? (
                            <Text
                                accessibilityRole="alert"
                                style={[
                                    styles.error,
                                    { color: palette.ink, borderLeftColor: palette.accent },
                                ]}
                            >
                                {shown}
                            </Text>
                        ) : null}
                    </>
                ) : null}
            </ScrollView>

            <View style={[styles.foot, { paddingBottom: insets.bottom + 6 }]}>
                {step === "hear" ? (
                    <>
                        <Button label="Continue" onPress={next} />
                        {!replay ? (
                            <Button
                                kind="ghost"
                                label="I already have an account"
                                onPress={() => {
                                    if (playingSample()) closePlayback();
                                    signOut({ discard: true }).catch(() => undefined);
                                }}
                            />
                        ) : null}
                    </>
                ) : null}
                {step === "fields" ? <Button label={fieldsLabel} onPress={next} /> : null}
                {step === "pick" ? (
                    <>
                        <Button
                            label="Start listening"
                            busy={busy}
                            onPress={() => {
                                startListening().catch(() => undefined);
                            }}
                        />
                        <Button
                            kind="ghost"
                            label="Not now"
                            disabled={busy}
                            onPress={() => {
                                save();
                                toPlan();
                            }}
                        />
                    </>
                ) : null}
            </View>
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

function Lead({ children }: { children: ReactNode }) {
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
        paddingTop: 2,
    },
    spacer: { width: 40 },
    count: { flex: 1, textAlign: "center" },
    skip: { fontFamily: FONT.sansMedium, fontSize: 13.5, paddingHorizontal: 10 },
    progress: { flexDirection: "row", gap: 6, paddingTop: 4, paddingHorizontal: 22 },
    bar: { flex: 1, height: 3, borderRadius: 2 },
    body: { paddingBottom: 24 },
    heading: {
        fontFamily: FONT.serifMedium,
        fontSize: 29,
        lineHeight: 32,
        letterSpacing: -0.3,
        marginTop: 18,
        marginHorizontal: 22,
        marginBottom: 8,
    },
    lead: { fontFamily: FONT.sans, fontSize: 15, lineHeight: 22, marginHorizontal: 22 },
    error: {
        fontFamily: FONT.sans,
        fontSize: 13.5,
        lineHeight: 19,
        marginTop: 12,
        marginHorizontal: 22,
        paddingLeft: 10,
        borderLeftWidth: 2,
    },
    foot: { paddingTop: 10, paddingHorizontal: 22, gap: 2 },
});
