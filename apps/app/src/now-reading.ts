import type { Document } from "@readaloud/core/document";
import type { LibraryItem, Progress } from "@readaloud/core/library-sync";
import { timeLeft, timeline } from "@readaloud/core/progress";
import { durationMs } from "@readaloud/core/timing";
import { useEffect, useState } from "react";
import { loadDocument } from "./document-files.ts";
import { useAllProgress, useLibraryItems } from "./library.ts";
import { useSettings } from "./settings.ts";

/**
 * The paper the person is part-way through: the most recently opened one that isn't finished.
 * Home marks it in the reading list and the mini player shows it. Until playback has its own
 * store, this is what "loaded" means; it never claims the voice is playing.
 */
export type NowReading = {
    item: LibraryItem;
    progress: Progress;
    /** "§2 Method" or "Abstract", once the paper's body has loaded. */
    section: string | null;
    msLeft: number;
};

export function useNowReading(): NowReading | null {
    const items = useLibraryItems();
    const all = useAllProgress();
    const settings = useSettings();
    const pick = (() => {
        const byId = new Map(items.map((item) => [item.id, item]));
        for (const progress of all) {
            const item = byId.get(progress.id);
            if (item === undefined || progress.finishedAt !== null || progress.lastOpenedAt === 0)
                continue;
            if (progress.at === null && progress.fraction <= 0) continue;
            return { item, progress };
        }
        return null;
    })();

    const id = pick?.item.id ?? null;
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
    return { item, progress, section, msLeft };
}
