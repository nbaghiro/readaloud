import type { Document } from "@readaloud/core/document";
import type { LibraryItem, Progress } from "@readaloud/core/library-sync";
import { timeLeft, timeline } from "@readaloud/core/progress";
import { durationMs } from "@readaloud/core/timing";
import { useEffect, useState } from "react";
import { loadDocument } from "./document-files.ts";
import { useAllProgress, useLibraryItems } from "./library.ts";
import { useReadingPosition } from "./reading-position.ts";
import { useSettings } from "./settings.ts";

/**
 * The paper the person is listening to: the one loaded in the player, or else the most recently
 * opened one that isn't finished. Home marks it in the reading list and the mini player shows it.
 */
export type NowReading = {
    item: LibraryItem;
    progress: Progress;
    /** "§2 Method" or "Abstract", once the paper's body has loaded. */
    section: string | null;
    msLeft: number;
    /** Whether the player has this paper loaded, so its controls act on it directly. */
    loaded: boolean;
    playing: boolean;
};

export function useNowReading(): NowReading | null {
    const items = useLibraryItems();
    const all = useAllProgress();
    const settings = useSettings();
    const position = useReadingPosition();
    const loadedId = position?.playback.documentId ?? null;
    const pick = (() => {
        const byId = new Map(items.map((item) => [item.id, item]));
        const loadedItem = loadedId === null ? undefined : byId.get(loadedId);
        const loadedProgress = all.find((progress) => progress.id === loadedId);
        if (loadedItem !== undefined && loadedProgress !== undefined) {
            return { item: loadedItem, progress: loadedProgress };
        }
        for (const progress of all) {
            const item = byId.get(progress.id);
            if (item === undefined || progress.finishedAt !== null || progress.lastOpenedAt === 0)
                continue;
            if (progress.at === null && progress.fraction <= 0) continue;
            return { item, progress };
        }
        return null;
    })();

    const id = pick !== null && pick.item.id !== loadedId ? pick.item.id : null;
    const [loaded, setLoaded] = useState<{ id: string; document: Document } | null>(null);
    useEffect(() => {
        if (id === null) return;
        let live = true;
        loadDocument(id).then(
            (document) => {
                if (live) setLoaded({ id, document });
            },
            () => undefined,
        );
        return () => {
            live = false;
        };
    }, [id]);

    const document = loaded !== null && loaded.id === id ? loaded.document : null;
    const sections = pick?.progress.sections;
    const line =
        document === null || sections === undefined
            ? null
            : timeline(document, sections, settings.skip);

    if (pick === null) return null;
    const { item, progress } = pick;
    if (position !== null && item.id === loadedId) {
        const status = position.playback.status;
        return {
            item,
            progress,
            section: position.section === "" ? null : position.section,
            msLeft: position.msLeft,
            loaded: true,
            playing: status === "playing" || status === "preparing",
        };
    }
    const at = progress.at;
    const current = document?.sections.find((section) => section.id === at?.sectionId) ?? null;
    const section =
        current === null
            ? null
            : current.number === ""
              ? current.title
              : `§${current.number} ${current.title}`;
    const msLeft =
        line !== null && at !== null
            ? timeLeft(line, at, settings.speed).totalMs
            : durationMs(item.spokenWords * (1 - progress.fraction), settings.speed);
    return { item, progress, section, msLeft, loaded: false, playing: false };
}
