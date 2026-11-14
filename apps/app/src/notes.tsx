import { sentenceIndex } from "@readaloud/core/reading-order";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
    KeyboardAvoidingView,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./button.tsx";
import { useDocument } from "./document-files.ts";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import {
    deleteNote,
    saveProgress,
    updateNote,
    useItem,
    useNotes,
    type LocalNote,
} from "./library.ts";
import { jumpTo, playbackState } from "./playback.ts";
import { sectionTag } from "./reading-position.ts";
import { TopBar } from "./top-bar.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** The sentences saved from a paper, each with a note the person can write under it. */
export function Notes() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const item = useItem(id);
    const notes = useNotes(id);
    const loaded = useDocument(id);
    const doc = loaded.state === "ready" ? loaded.document : null;
    const index = useMemo(() => (doc === null ? null : sentenceIndex(doc)), [doc]);

    const open = (note: LocalNote) => {
        const entry = index?.get(note.sentenceIds[note.sentenceIds.length - 1] ?? "");
        if (entry === undefined) return;
        const ref = {
            sectionId: entry.sectionId,
            blockId: entry.blockId,
            sentenceId: entry.sentenceId,
        };
        if (playbackState().documentId === id) {
            jumpTo(ref);
            router.back();
            return;
        }
        saveProgress(id, { at: ref });
        router.push({ pathname: "/reader/[id]", params: { id } });
    };

    return (
        <KeyboardAvoidingView
            behavior="padding"
            style={[styles.screen, { backgroundColor: palette.bg }]}
        >
            <TopBar left={<IconButton icon="chevL" label="Back" onPress={() => router.back()} />} />
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
            >
                <Display>Notes</Display>
                <Text numberOfLines={2} style={[styles.paper, { color: palette.ink3 }]}>
                    {item?.title ?? doc?.title ?? ""}
                </Text>
                <View style={[styles.list, { borderTopColor: palette.rule }]}>
                    {notes.length === 0 ? (
                        <Text style={[styles.empty, { color: palette.ink3 }]}>
                            Hold a sentence in the reader to save it here.
                        </Text>
                    ) : (
                        notes.map((note) => (
                            <NoteRow
                                key={note.id}
                                note={note}
                                where={
                                    doc === null
                                        ? ""
                                        : sectionTag(
                                              doc,
                                              index?.get(note.sentenceIds[0] ?? "")?.sectionId,
                                          )
                                }
                                onOpen={() => open(note)}
                            />
                        ))
                    )}
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

function NoteRow({ note, where, onOpen }: { note: LocalNote; where: string; onOpen: () => void }) {
    const palette = usePalette();
    const [body, setBody] = useState(note.body);
    return (
        <View style={[styles.note, { borderBottomColor: palette.line }]}>
            <Pressable
                accessibilityRole="button"
                accessibilityHint="Opens this sentence in the reader"
                onPress={onOpen}
            >
                <Text style={[styles.quote, { color: palette.ink2 }]}>{note.quote}</Text>
            </Pressable>
            <TextInput
                value={body}
                onChangeText={setBody}
                onEndEditing={() => {
                    if (body !== note.body) updateNote(note.id, body);
                }}
                multiline
                placeholder="Add a note"
                placeholderTextColor={palette.ink3}
                selectionColor={palette.accent}
                style={[styles.body, { color: palette.ink }]}
            />
            <View style={styles.meta}>
                <Text style={[styles.metaText, { color: palette.ink3 }]}>
                    {[where, DATE.format(note.createdAt)].filter(Boolean).join(" · ")}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => deleteNote(note.id)}
                >
                    <Text style={[styles.delete, { color: palette.accent }]}>Delete</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    paper: { ...SERIF_ITALIC, fontSize: 15, marginHorizontal: 22 },
    list: { marginTop: 14, marginHorizontal: 22, borderTopWidth: 1 },
    empty: { ...SERIF_ITALIC, fontSize: 15, paddingVertical: 14 },
    note: { paddingVertical: 12, borderBottomWidth: 1, gap: 6 },
    quote: { ...SERIF_ITALIC, fontSize: 16, lineHeight: 23 },
    body: {
        fontFamily: FONT.sans,
        fontSize: 15,
        lineHeight: 21,
        paddingVertical: 4,
        paddingHorizontal: 0,
    },
    meta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    metaText: { fontFamily: FONT.sans, fontSize: 12 },
    delete: { fontFamily: FONT.sansMedium, fontSize: 13 },
});
