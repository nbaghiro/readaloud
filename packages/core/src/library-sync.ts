import type { Document, SentenceRef } from "./document.ts";

/**
 * The account's library as the server keeps it. The app reads and writes its own SQLite copy and
 * syncs it with `pull` and `push`, so every screen works from local data. Records are
 * last-writer-wins by `updatedAt`; a deletion is a record with `deletedAt` set.
 */

export type SourceKind = "arxiv" | "paste" | "url" | "doi" | "pdf" | "scan" | "email";

export type LibraryItem = {
    /** Same as the document's id. */
    id: string;
    title: string;
    byline: string;
    sourceKind: SourceKind;
    arxivId: string | null;
    folderId: string | null;
    coverUri: string | null;
    pageCount: number | null;
    /** Words read aloud with the default skips, for "31 min" at the current speed. */
    spokenWords: number;
    addedAt: number;
    favourite: boolean;
    /** arXiv categories ("cs.LG"), filled at ingest; empty for other sources. */
    categories: string[];
    /**
     * Changes whenever the server's parsed body changes (a new arXiv version, a parser fix), so
     * the app fetches the body again instead of keeping the one it saved.
     */
    bodyRevision: string;
};

export type Folder = {
    id: string;
    name: string;
    /** Order in the folder list, ascending. */
    position: number;
};

export type SectionSelection = Record<string, boolean>;

export type Progress = {
    /** The document's id. */
    id: string;
    at: SentenceRef | null;
    /** Share of spoken words before `at`, 0 to 1, with the selection at the time. */
    fraction: number;
    listenedMs: number;
    sections: SectionSelection;
    lastOpenedAt: number;
    finishedAt: number | null;
};

export type Note = {
    id: string;
    documentId: string;
    /** The sentence the note was made on and the one before it. */
    sentenceIds: string[];
    quote: string;
    body: string;
};

export type SkipSettings = {
    citations: boolean;
    footnotes: boolean;
    references: boolean;
    captions: boolean;
    headers: boolean;
};

export type ReadingSettings = {
    font: "garamond" | "publicSans" | "atkinson" | "lexend" | "openDyslexic";
    /** Added to the 18.5 pt default, -4 to +8. */
    sizeDelta: number;
    lineSpacing: "tight" | "normal" | "loose";
    highlight: "word" | "sentence" | "off";
    theme: "system" | "light" | "dark";
    skip: SkipSettings;
    speed: number;
    voiceId: string;
    /** Field ids from `fields.ts`, chosen in onboarding, for Discover. */
    fields: string[];
    onboarded: boolean;
};

export type RecordKind = "item" | "folder" | "progress" | "note" | "settings";

type RecordOf<K extends RecordKind, D> = {
    kind: K;
    id: string;
    updatedAt: number;
    deletedAt: number | null;
    data: D;
};

export type SyncRecord =
    | RecordOf<"item", LibraryItem>
    | RecordOf<"folder", Folder>
    | RecordOf<"progress", Progress>
    | RecordOf<"note", Note>
    /** One record per account, id "settings". */
    | RecordOf<"settings", ReadingSettings>;

export type PullResult = {
    records: SyncRecord[];
    cursor: string;
    /** True when another pull would return more. */
    more: boolean;
};

export type PushResult = {
    /** Records (by kind and id) the server kept a newer version of. The next pull brings it. */
    rejected: { kind: RecordKind; id: string }[];
};

export interface LibrarySyncService {
    /**
     * Changes since `cursor`, or everything when it's null. Rejects with `conflict` when the
     * cursor can't be used any more (deletions compacted, an account restored); the app then
     * pulls everything from a null cursor and replaces its copy, keeping edits it hasn't pushed.
     */
    pull(cursor: string | null): Promise<PullResult>;
    /**
     * Stores records, last writer wins by `updatedAt`. For an item, only `folderId` and `favourite`
     * are taken from the push; the server keeps its own title, cover, categories and the rest.
     */
    push(records: SyncRecord[]): Promise<PushResult>;
    /**
     * The full parsed document, in the model version the app reads. Rejects with `needs_update`
     * when the server can't serve that version, and `not_found` when the paper is gone. Large, so
     * it isn't part of the records.
     */
    getDocument(id: string, options: { modelVersion: number }): Promise<Document>;
}
