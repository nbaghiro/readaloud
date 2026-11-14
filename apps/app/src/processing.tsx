import type { IngestJob } from "@readaloud/core/ingest";
import { isServiceError, toServiceError } from "@readaloud/core/service-error";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { backend } from "./backend.ts";
import { Button, IconButton } from "./button.tsx";
import { ChooseSections } from "./choose-sections.tsx";
import { FONT } from "./fonts.ts";
import { noticeWhenDone } from "./job-notice.ts";
import { JobSteps } from "./job-steps.tsx";
import { useJob } from "./library.ts";
import { trackJob } from "./sync.ts";
import { TopBar } from "./top-bar.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

function isRunning(job: IngestJob): boolean {
    return job.state === "queued" || job.state === "running";
}

function preparing(job: IngestJob): string {
    if (job.input.kind === "scan") return "Preparing your pages";
    if (job.input.kind === "paste") return "Preparing your text";
    return "Preparing your paper";
}

function endedTitle(job: IngestJob): string {
    if (job.state === "needs_server") return "Not available yet";
    if (job.state === "cancelled") return "Adding stopped";
    return job.input.kind === "paste" ? "This text couldn't be added" : "This couldn't be added";
}

/**
 * The ingest job's own screen: the named steps while it runs, "Choose what to hear" once the
 * paper is in the library, and what to do instead when it can't be added.
 */
export function Processing() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const { id } = useLocalSearchParams<{ id: string }>();
    const job = useJob(id);
    const [missing, setMissing] = useState<string | null>(null);
    const running = job !== null && isRunning(job);
    const runningRef = useRef(running);
    useEffect(() => {
        runningRef.current = running;
    }, [running]);

    // Opened from a link or after a relaunch, the job may not be followed yet.
    useEffect(() => {
        let live = true;
        backend.ingest.get(id).then(
            (fresh) => {
                if (live) trackJob(fresh);
            },
            (error: unknown) => {
                if (live && isServiceError(error, "not_found")) setMissing(error.message);
            },
        );
        return () => {
            live = false;
            if (runningRef.current) noticeWhenDone(id);
        };
    }, [id]);

    const close = () => router.back();
    const top = (
        <TopBar left={<IconButton icon="x" label="Close" onPress={close} />} style={styles.bar} />
    );

    if (job !== null && job.state === "done" && job.documentId !== null) {
        return (
            <View style={[styles.page, { backgroundColor: palette.bg }]}>
                {top}
                <ChooseSections job={job} documentId={job.documentId} />
            </View>
        );
    }

    return (
        <View style={[styles.page, { backgroundColor: palette.bg }]}>
            {top}
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
                {job === null ? (
                    missing !== null ? (
                        <>
                            <Display>This couldn&apos;t be found</Display>
                            <Text style={[styles.intro, { color: palette.ink2 }]}>{missing}</Text>
                        </>
                    ) : null
                ) : isRunning(job) || job.state === "done" ? (
                    <>
                        <Display>{preparing(job)}</Display>
                        <Text style={[styles.intro, { color: palette.ink2 }]}>
                            Most papers take under a minute. You can leave this screen; you&apos;ll
                            get a notification when it&apos;s ready.
                        </Text>
                        <JobSteps job={job} />
                    </>
                ) : (
                    <Ended job={job} />
                )}
            </ScrollView>
        </View>
    );
}

function Ended({ job }: { job: IngestJob }) {
    const palette = usePalette();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const kind = job.input.kind;
    const retryable = job.state === "failed" || job.state === "cancelled";

    const retry = () => {
        setBusy(true);
        backend.ingest.retry(job.id).then(
            (next) => {
                trackJob(next);
                setBusy(false);
            },
            (error: unknown) => {
                setMessage(toServiceError(error).message);
                setBusy(false);
            },
        );
    };

    const body =
        job.state === "cancelled"
            ? "You stopped adding this before it finished. You can start it again."
            : (job.error?.message ?? "Something went wrong. Please try again.");

    return (
        <>
            <Display>{endedTitle(job)}</Display>
            <Text style={[styles.intro, { color: palette.ink2 }]}>{message ?? body}</Text>
            {job.steps.length > 0 ? <JobSteps job={job} /> : null}
            <View style={styles.actions}>
                {retryable ? <Button label="Try again" busy={busy} onPress={retry} /> : null}
                {!retryable && kind === "doi" ? (
                    // Opened from Paste a link, so going back is where an arXiv link goes.
                    <Button label="Paste an arXiv link" onPress={() => router.back()} />
                ) : null}
                {!retryable && (kind === "scan" || kind === "pdf") ? (
                    <Button
                        label="Paste a link"
                        onPress={() =>
                            router.replace({ pathname: "/link", params: { mode: "link" } })
                        }
                    />
                ) : null}
                <Button
                    kind={!retryable && kind === "url" ? "primary" : "ghost"}
                    label={!retryable && kind === "url" ? "Paste text" : "Paste the text instead"}
                    onPress={() => router.replace("/sheet/paste")}
                />
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    // A page sheet starts below the status bar, so the top inset is already taken.
    page: { flex: 1, paddingTop: 8 },
    bar: { justifyContent: "flex-start" },
    intro: {
        fontFamily: FONT.sans,
        fontSize: 15.5,
        lineHeight: 23,
        marginHorizontal: 22,
    },
    actions: { marginTop: 24, marginHorizontal: 22, gap: 4 },
});
