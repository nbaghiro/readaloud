import { shortBylineFor } from "@readaloud/arxiv/byline";
import type { Document } from "@readaloud/core/document";
import { noteQuote } from "@readaloud/core/note-quote";
import { sentenceNumber } from "@readaloud/core/progress";
import { sentenceIndex } from "@readaloud/core/reading-order";
import { toggleSection } from "@readaloud/core/sections";
import { formatClock } from "@readaloud/core/timing";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, IconButton } from "./button.tsx";
import { useDocument } from "./document-files.ts";
import { FONT } from "./fonts.ts";
import { addNote, useItem } from "./library.ts";
import {
    jumpTo,
    openDocument,
    play,
    playbackState,
    setSelection,
    stepSentence,
    toggle,
} from "./playback.ts";
import { ReaderDock } from "./reader-dock.tsx";
import { ReaderPage } from "./reader-page.tsx";
import { useReadingPosition } from "./reading-position.ts";
import { useSettings } from "./settings.ts";
import { Toast, useToast } from "./toast.tsx";
import { TopBar } from "./top-bar.tsx";
import { SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/** "Vaswani, Shazeer, Parmar et al." stays as is; a short author list is written out in full. */
export function authorLine(doc: Document): string {
    const names = doc.authors.map((author) => author.name);
    if (names.length === 0) return doc.byline;
    if (names.length > 4) return doc.byline;
    if (names.length === 1) return names[0] ?? "";
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function year(doc: Document): string | null {
    return doc.published?.slice(0, 4) ?? null;
}

function kicker(doc: Document): string {
    const when = year(doc);
    const source =
        doc.source.kind === "arxiv"
            ? "arXiv preprint"
            : doc.source.kind === "paste"
              ? "Pasted text"
              : "Document";
    return when === null ? source : `${source} · ${when}`;
}

export function Reader() {
    const { id, play: autoplay } = useLocalSearchParams<{ id: string; play?: string }>();
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const item = useItem(id);
    const loaded = useDocument(id);
    const doc = loaded.state === "ready" ? loaded.document : null;

    useEffect(() => {
        if (doc === null) return;
        openDocument(
            doc,
            item === null
                ? null
                : {
                      title: item.title,
                      byline: item.byline,
                      coverUri: item.coverUri,
                      pageCount: item.pageCount,
                  },
            { force: true },
        );
        if (autoplay === "1") play();
        // The library row can change while reading (a sync); only a new body reopens it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [doc]);

    const top = (
        <TopBar
            style={{ paddingTop: insets.top + 4 }}
            left={<IconButton icon="chevL" label="Back" onPress={() => router.back()} />}
            right={
                doc === null ? undefined : (
                    <>
                        <IconButton
                            icon="list"
                            label="Sections"
                            onPress={() => router.push("/sheet/sections")}
                        />
                        <IconButton
                            icon="type"
                            label="Text and display"
                            onPress={() => router.push("/sheet/display")}
                        />
                    </>
                )
            }
            center={
                doc === null ? undefined : (
                    <SmallCaps size={13} color={palette.ink3} numberOfLines={1}>
                        {[
                            doc.authors.length > 0 ? shortBylineFor(doc.authors) : doc.byline,
                            year(doc),
                        ]
                            .filter(Boolean)
                            .join(" · ")}
                    </SmallCaps>
                )
            }
        />
    );

    if (loaded.state === "error") {
        return (
            <View style={[styles.screen, { backgroundColor: palette.bg }]}>
                {top}
                <View style={styles.message}>
                    <Text style={[styles.messageText, { color: palette.ink2 }]}>
                        {loaded.error.message}
                    </Text>
                    <Button label="Try again" kind="secondary" onPress={loaded.retry} />
                </View>
            </View>
        );
    }

    return (
        <View style={[styles.screen, { backgroundColor: palette.bg }]}>
            {top}
            {doc === null ? (
                <View style={styles.message}>
                    <ActivityIndicator color={palette.ink3} />
                </View>
            ) : (
                <Opened doc={doc} />
            )}
        </View>
    );
}

function Opened({ doc }: { doc: Document }) {
    const palette = usePalette();
    const settings = useSettings();
    const toast = useToast();
    const position = useReadingPosition();
    const index = useMemo(() => sentenceIndex(doc), [doc]);
    const ready = position !== null && position.doc === doc;
    const playback = ready ? position.playback : null;

    useEffect(() => {
        if (playback?.error != null) toast.show(playback.error);
        // Only a new error is shown.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playback?.error]);

    if (!ready || playback === null) {
        return (
            <View style={styles.message}>
                <ActivityIndicator color={palette.ink3} />
            </View>
        );
    }

    const onSentence = (sentenceId: string) => {
        const entry = index.get(sentenceId);
        if (entry === undefined) return;
        jumpTo({ sectionId: entry.sectionId, blockId: entry.blockId, sentenceId });
        const status = playbackState().status;
        if (status !== "playing" && status !== "preparing") play();
    };

    const onHold = (sentenceId: string) => {
        const quote = noteQuote(doc, sentenceId);
        const entry = index.get(sentenceId);
        if (quote === null || entry === undefined) return;
        addNote(doc.id, quote.sentenceIds, quote.quote);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        const number = sentenceNumber(position.line, entry);
        toast.show(
            number === null ? "Saved to notes" : `Saved sentence ${number.index} to notes`,
            "check",
        );
    };

    const playing = playback.status === "playing" || playback.status === "preparing";

    return (
        <>
            <View style={[styles.runningHead, { borderBottomColor: palette.rule }]}>
                <SmallCaps size={12} weight="regular" color={palette.ink3} numberOfLines={1}>
                    {doc.shortTitle}
                </SmallCaps>
                <Text style={[styles.folio, { color: palette.ink3 }]}>{position.page}</Text>
            </View>
            <ReaderPage
                doc={doc}
                kicker={kicker(doc)}
                authors={authorLine(doc)}
                at={playback.at}
                word={playback.word}
                playing={playing}
                selection={playback.selection}
                settings={settings}
                times={position.times}
                onSentence={onSentence}
                onHold={onHold}
                onInclude={(sectionId) =>
                    setSelection(toggleSection(doc, playback.selection, sectionId))
                }
            />
            <ReaderDock
                cells={position.cells}
                speed={settings.speed}
                playing={playing}
                remaining={`−${formatClock(position.msLeft)}`}
                onOpenPlayer={() => router.push("/player")}
                onSpeed={() => router.push("/sheet/speed")}
                onPrevious={() => stepSentence(-1)}
                onToggle={toggle}
                onNext={() => stepSentence(1)}
            />
            <Toast state={toast} />
        </>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    message: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 22 },
    messageText: { fontFamily: FONT.sans, fontSize: 15, textAlign: "center" },
    runningHead: {
        marginHorizontal: 22,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 12,
        borderBottomWidth: 1,
        paddingBottom: 4,
    },
    folio: { fontFamily: FONT.serif, fontSize: 12 },
});
