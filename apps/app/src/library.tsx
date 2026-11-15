import type { Folder, LibraryItem, Progress } from "@readaloud/core/library-sync";
import { countOf } from "@readaloud/core/number-words";
import { starterOffer } from "@readaloud/core/starter-folders";
import { minutes } from "@readaloud/core/timing";
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ContentsRow } from "./contents-row.tsx";
import { FolderDrawer } from "./folder-drawer.tsx";
import { FolderPaperRow, FolderRow } from "./folder-row.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import {
    addFolder,
    deleteFolder,
    moveToFolder,
    renameFolder,
    useAllProgress,
    useFolders,
    useLibraryItems,
} from "./library.ts";
import { askText, chooseAction, confirm } from "./native-prompts.ts";
import { useNowReading } from "./now-reading.ts";
import { useOpenFolders } from "./open-folders.ts";
import { SectionHead } from "./section-head.tsx";
import { useSession } from "./session.ts";
import { wordsPerMinute } from "./playback.ts";
import { useSettings } from "./settings.ts";
import { StarterAlso, StarterRows } from "./starter-folders.tsx";
import { StatusBackdrop } from "./status-backdrop.tsx";
import { Toast, useToast } from "./toast.tsx";
import { Masthead } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const RECENT_ROWS = 3;

function inProgress(progress: Progress | undefined): boolean {
    return progress !== undefined && progress.finishedAt === null && progress.fraction > 0;
}

/**
 * The Folders tab: every folder with a Roman numeral, a dotted leader and its count, open folders
 * listing their papers, then the papers added most recently. Long-press a folder to rename or
 * delete it, and a paper to move it. Until there are three folders, ready names make one in a tap.
 */
export function Library() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const session = useSession();
    const items = useLibraryItems();
    const folders = useFolders();
    const all = useAllProgress();
    const now = useNowReading();
    const { speed, voiceId } = useSettings();
    const toast = useToast();
    const [showAll, setShowAll] = useState(false);
    const [arrived, setArrived] = useState<string | null>(null);
    const accountId = session.status === "signedIn" ? session.accountId : null;
    const { open, toggle } = useOpenFolders(accountId, folders[0]?.id ?? null);
    const progress = useMemo(() => new Map(all.map((entry) => [entry.id, entry])), [all]);

    const byFolder = useMemo(() => {
        const map = new Map<string, LibraryItem[]>();
        for (const item of items) {
            if (item.folderId === null) continue;
            map.set(item.folderId, [...(map.get(item.folderId) ?? []), item]);
        }
        return map;
    }, [items]);

    const folio = (item: LibraryItem): string => {
        if (item.id === now?.item.id) return `${Math.max(1, Math.round(now.msLeft / 60_000))} min`;
        const entry = progress.get(item.id);
        const left = inProgress(entry) ? 1 - (entry?.fraction ?? 0) : 1;
        return `${Math.max(1, minutes(item.spokenWords * left, speed, wordsPerMinute(voiceId)))} min`;
    };

    const openPaper = (id: string) => router.push({ pathname: "/reader/[id]", params: { id } });

    const offer = starterOffer(folders.map((folder) => folder.name));

    const create = (name: string): Folder => {
        const folder = addFolder(name);
        setArrived(folder.id);
        if (!open.includes(folder.id)) toggle(folder.id);
        return folder;
    };

    const newFolder = async (): Promise<Folder | null> => {
        const name = await askText("New folder", { action: "Create" });
        return name === null ? null : create(name);
    };

    const folderMenu = async (folder: Folder) => {
        const choice = await chooseAction(folder.name, [
            { label: "Rename" },
            { label: "Delete folder", destructive: true },
        ]);
        if (choice === 0) {
            const name = await askText("Rename folder", {
                initial: folder.name,
                action: "Rename",
            });
            if (name !== null && name !== folder.name) renameFolder(folder.id, name);
        } else if (choice === 1) {
            const count = byFolder.get(folder.id)?.length ?? 0;
            const ok = await confirm(
                `Delete "${folder.name}"?`,
                count === 0
                    ? "The folder is empty."
                    : `Its ${countOf(count, "paper")} stay in your library, outside any folder.`,
                "Delete folder",
            );
            if (ok) deleteFolder(folder.id);
        }
    };

    const moveMenu = async (item: LibraryItem) => {
        const targets = folders.filter((folder) => folder.id !== item.folderId);
        const options = [
            ...targets.map((folder) => ({ label: folder.name })),
            ...(item.folderId !== null ? [{ label: "Not in a folder" }] : []),
            { label: "New folder…" },
        ];
        const choice = await chooseAction("Move to a folder", options, item.title);
        if (choice === null) return;
        const target = targets[choice];
        if (target !== undefined) {
            moveToFolder(item.id, target.id);
            toast.show(`Moved to ${target.name}`, "check");
            return;
        }
        if (item.folderId !== null && choice === targets.length) {
            moveToFolder(item.id, null);
            toast.show("Taken out of its folder", "check");
            return;
        }
        const created = await newFolder();
        if (created !== null) {
            moveToFolder(item.id, created.id);
            toast.show(`Moved to ${created.name}`, "check");
        }
    };

    const recent = showAll ? items : items.slice(0, RECENT_ROWS);

    return (
        <View style={styles.flex}>
            <ScrollView
                style={{ backgroundColor: palette.bg }}
                contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 16 }}
            >
                <Masthead
                    title="Folders"
                    left={countOf(folders.length, "collection")}
                    right={countOf(items.length, "paper")}
                    style={styles.mast}
                />

                <View style={styles.tree}>
                    {folders.map((folder, i) => {
                        const papers = byFolder.get(folder.id) ?? [];
                        const isOpen = open.includes(folder.id);
                        return (
                            <View key={folder.id}>
                                <FolderRow
                                    index={i + 1}
                                    name={folder.name}
                                    count={papers.length}
                                    open={isOpen}
                                    arriving={folder.id === arrived}
                                    onPress={() => toggle(folder.id)}
                                    onLongPress={() => {
                                        folderMenu(folder).catch(() => undefined);
                                    }}
                                />
                                {isOpen
                                    ? papers.map((item) => (
                                          <PaperPress
                                              key={item.id}
                                              onPress={() => openPaper(item.id)}
                                              onLongPress={() => {
                                                  moveMenu(item).catch(() => undefined);
                                              }}
                                          >
                                              <FolderPaperRow
                                                  title={item.title}
                                                  folio={folio(item)}
                                                  current={item.id === now?.item.id}
                                              />
                                          </PaperPress>
                                      ))
                                    : null}
                                {isOpen && papers.length === 0 ? (
                                    <FolderDrawer name={folder.name} />
                                ) : null}
                            </View>
                        );
                    })}
                    {offer.kind === "rows" ? (
                        <StarterRows
                            names={offer.names}
                            onPick={create}
                            onOwn={() => {
                                newFolder().catch(() => undefined);
                            }}
                        />
                    ) : (
                        <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                                newFolder().catch(() => undefined);
                            }}
                            style={({ pressed }) => [
                                styles.newFolder,
                                { opacity: pressed ? 0.6 : 1 },
                            ]}
                        >
                            <Icon name="plus" color={palette.accent} size={ICON_SIZE.small} />
                            <Text style={[styles.newFolderText, { color: palette.accent }]}>
                                New folder
                            </Text>
                        </Pressable>
                    )}
                    {offer.kind === "also" ? (
                        <StarterAlso names={offer.names} onPick={create} />
                    ) : null}
                </View>

                <SectionHead
                    title="Recently added"
                    {...(items.length > RECENT_ROWS
                        ? {
                              link: showAll ? "Show fewer" : "Show all",
                              onLink: () => setShowAll(!showAll),
                          }
                        : {})}
                />
                <View style={styles.toc}>
                    {recent.map((item, i) => {
                        const current = item.id === now?.item.id;
                        return (
                            <PaperPress
                                key={item.id}
                                onPress={() => openPaper(item.id)}
                                onLongPress={() => {
                                    moveMenu(item).catch(() => undefined);
                                }}
                            >
                                <ContentsRow
                                    number={i + 1}
                                    title={item.title}
                                    byline={
                                        current
                                            ? [
                                                  now?.playing ? "Playing" : "Paused",
                                                  ...(now?.section ? [now.section] : []),
                                              ].join(" · ")
                                            : item.byline
                                    }
                                    folio={folio(item)}
                                    current={current}
                                />
                            </PaperPress>
                        );
                    })}
                    {items.length === 0 ? (
                        <Text style={[styles.empty, { color: palette.ink3 }]}>
                            Papers you add will appear here.
                        </Text>
                    ) : null}
                </View>
            </ScrollView>
            <StatusBackdrop />
            <Toast state={toast} bottom={24} />
        </View>
    );
}

/** Opens a paper on a tap and offers to move it on a long press; the row inside only draws. */
function PaperPress({
    children,
    onPress,
    onLongPress,
}: {
    children: ReactNode;
    onPress: () => void;
    onLongPress: () => void;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityHint="Long-press to move it to a folder."
            onPress={onPress}
            onLongPress={onLongPress}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
            <View pointerEvents="none">{children}</View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    mast: { marginTop: 10 },
    tree: { marginTop: 10, marginHorizontal: 22 },
    newFolder: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10 },
    newFolderText: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
    toc: { marginHorizontal: 22 },
    empty: { ...SERIF_ITALIC, fontSize: 15, paddingVertical: 10 },
});
