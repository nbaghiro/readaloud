import { parseArxivId } from "@readaloud/arxiv/arxiv-id";
import type { IngestInput, IngestJob } from "@readaloud/core/ingest";
import { connectorMessage, INVALID_LINK, inputFromLink } from "@readaloud/core/ingest-route";
import { getDocumentAsync } from "expo-document-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, IconButton } from "./button.tsx";
import { Field } from "./field.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { useJobs, useLibraryItems } from "./library.ts";
import { ListLabel } from "./list-label.tsx";
import { Group, OptionRow } from "./option-row.tsx";
import { startIngest } from "./start-ingest.ts";
import { TopBar } from "./top-bar.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const PICKER_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/epub+zip",
];

const OTHER_FILES =
    "Word documents and EPUBs can't be read in this version yet. If the paper is on arXiv, paste its arXiv link instead.";

type Place = { icon: IconName; title: string; picker: boolean; name: string };

const PLACES: Place[] = [
    { icon: "file", title: "Files on this phone", picker: true, name: "Files" },
    { icon: "cloud", title: "iCloud Drive", picker: true, name: "iCloud Drive" },
    { icon: "drive", title: "Google Drive", picker: false, name: "Google Drive" },
    { icon: "box", title: "Dropbox", picker: false, name: "Dropbox" },
    { icon: "zotero", title: "Zotero library", picker: false, name: "Zotero" },
];

const RECENT_KINDS: ReadonlySet<IngestInput["kind"]> = new Set(["arxiv", "doi", "url", "pdf"]);
const RECENT_ROWS = 5;

function day(ms: number): string {
    const now = new Date();
    const then = new Date(ms).toDateString();
    if (then === now.toDateString()) return "today";
    if (then === new Date(now.getTime() - 86_400_000).toDateString()) return "yesterday";
    return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function fileSize(bytes: number): string {
    if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

function inputName(input: IngestInput): string {
    switch (input.kind) {
        case "arxiv":
            return input.ref;
        case "doi":
            return input.doi;
        case "url":
            return input.url.replace(/^https?:\/\//, "");
        case "pdf":
            return input.fileName;
        default:
            return "";
    }
}

function jobNote(job: IngestJob): string {
    if (job.state === "queued" || job.state === "running") return "Adding";
    if (job.state === "needs_server") return "Not available yet";
    if (job.state === "failed") return "Couldn't be added";
    if (job.state === "cancelled") return "Stopped";
    if (job.input.kind === "pdf") return fileSize(job.input.bytes);
    return "Added";
}

/** Paste a link and Upload a file: one screen, two modes, as in the design. */
export function AddLink() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const { mode } = useLocalSearchParams<{ mode?: string }>();
    const file = mode === "file";
    const [link, setLink] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const jobs = useJobs();
    const items = useLibraryItems();
    const recent = jobs.filter((job) => RECENT_KINDS.has(job.input.kind)).slice(0, RECENT_ROWS);

    const start = async (input: IngestInput) => {
        setBusy(true);
        setMessage(null);
        setMessage(await startIngest(input));
        setBusy(false);
    };

    const addLink = () => {
        const input = inputFromLink(link, parseArxivId);
        if (input === null) {
            setMessage(link.trim() === "" ? "Paste a link to add it." : INVALID_LINK);
            return;
        }
        start(input).catch(() => setBusy(false));
    };

    const pick = async () => {
        setMessage(null);
        const result = await getDocumentAsync({ type: PICKER_TYPES, copyToCacheDirectory: true });
        const asset = result.canceled ? undefined : result.assets[0];
        if (asset === undefined) return;
        const pdf = asset.mimeType === "application/pdf" || /\.pdf$/i.test(asset.name);
        if (!pdf) {
            setMessage(OTHER_FILES);
            return;
        }
        await start({
            kind: "pdf",
            fileUri: asset.uri,
            fileName: asset.name,
            bytes: asset.size ?? 0,
        });
    };

    const choose = (place: Place) => {
        if (place.picker) {
            pick().catch(() => setMessage("That file couldn't be opened. Please try another."));
        } else {
            setMessage(connectorMessage(place.name));
        }
    };

    const openJob = (job: IngestJob) => {
        if (job.state === "done" && job.documentId !== null) {
            router.push({ pathname: "/reader/[id]", params: { id: job.documentId } });
        } else {
            router.push({ pathname: "/job/[id]", params: { id: job.id } });
        }
    };

    const note =
        message === null ? null : (
            <Text
                accessibilityLiveRegion="polite"
                style={[styles.message, { color: palette.ink2 }]}
            >
                {message}
            </Text>
        );

    return (
        <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
            <TopBar left={<IconButton icon="chevL" label="Back" onPress={() => router.back()} />} />
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
            >
                <Display>{file ? "Upload a file" : "Paste a link"}</Display>
                <Text style={[styles.intro, { color: palette.ink2 }]}>
                    {file
                        ? "Reading PDFs, Word documents and EPUBs is coming. For now, paste the paper's arXiv link or its text."
                        : "An arXiv link or ID. DOIs, web articles and PDF links can't be added in this version yet; you can paste an article's text instead."}
                </Text>
                {file ? (
                    note
                ) : (
                    <>
                        <Field
                            icon="link"
                            value={link}
                            onChangeText={(text) => {
                                setLink(text);
                                setMessage(null);
                            }}
                            placeholder="arXiv, DOI or web link"
                            accessibilityLabel="Link"
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoFocus
                            keyboardType="url"
                            returnKeyType="go"
                            textContentType="URL"
                            onSubmitEditing={addLink}
                        />
                        {note}
                        <View style={styles.pad}>
                            <Button label="Add to library" busy={busy} onPress={addLink} />
                        </View>
                    </>
                )}

                <ListLabel title={file ? "Choose from" : "Or choose a file"} />
                <Group>
                    {PLACES.map((place, i) => (
                        <OptionRow
                            key={place.title}
                            icon={place.icon}
                            title={place.title}
                            chevron
                            first={i === 0}
                            onPress={() => choose(place)}
                        />
                    ))}
                </Group>

                {recent.length > 0 ? (
                    <>
                        <ListLabel title="Recently added" />
                        <Group>
                            {recent.map((job, i) => {
                                const item =
                                    job.documentId === null
                                        ? undefined
                                        : items.find((entry) => entry.id === job.documentId);
                                return (
                                    <OptionRow
                                        key={job.id}
                                        first={i === 0}
                                        leading={
                                            <Icon
                                                name="file"
                                                color={palette.ink}
                                                size={ICON_SIZE.small}
                                            />
                                        }
                                        title={item?.title ?? inputName(job.input)}
                                        note={`${jobNote(job)} · ${day(job.createdAt)}`}
                                        onPress={() => openJob(job)}
                                    />
                                );
                            })}
                        </Group>
                    </>
                ) : null}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    intro: {
        fontFamily: FONT.sans,
        fontSize: 15.5,
        lineHeight: 23,
        marginHorizontal: 22,
        marginBottom: 18,
    },
    message: {
        ...SERIF_ITALIC,
        fontSize: 15,
        lineHeight: 21,
        marginHorizontal: 22,
        marginTop: 10,
    },
    pad: { paddingHorizontal: 22, marginTop: 12 },
});
