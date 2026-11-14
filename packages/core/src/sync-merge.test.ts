import { describe, expect, it } from "vitest";
import type { LibraryItem, SyncRecord } from "./library-sync.ts";
import {
    acceptsIncoming,
    latestPerRecord,
    mergeItemPush,
    needsPush,
    recordKey,
} from "./sync-merge.ts";

const folder = (id: string, updatedAt: number, name: string): SyncRecord => ({
    kind: "folder",
    id,
    updatedAt,
    deletedAt: null,
    data: { id, name, position: 0 },
});

describe("sync merge", () => {
    it("lets the last writer win, ties going to the incoming record", () => {
        expect(acceptsIncoming(null, 1)).toBe(true);
        expect(acceptsIncoming(5, 6)).toBe(true);
        expect(acceptsIncoming(5, 5)).toBe(true);
        expect(acceptsIncoming(5, 4)).toBe(false);
    });

    it("knows which rows need pushing", () => {
        expect(needsPush(10, null)).toBe(true);
        expect(needsPush(10, 9)).toBe(true);
        expect(needsPush(10, 10)).toBe(false);
    });

    it("keeps the newest version of each record", () => {
        const records = [folder("a", 1, "Old"), folder("b", 1, "B"), folder("a", 3, "New")];
        const latest = latestPerRecord(records);
        expect(latest).toHaveLength(2);
        expect(latest.find((r) => r.id === "a")?.data).toMatchObject({ name: "New" });
        expect(recordKey(records[0] as SyncRecord)).toBe("folder:a");
    });

    it("takes only the person's fields from a pushed item", () => {
        const stored: LibraryItem = {
            id: "d1",
            title: "Attention Is All You Need",
            byline: "Vaswani et al.",
            sourceKind: "arxiv",
            arxivId: "1706.03762",
            folderId: null,
            coverUri: "file:///cover.png",
            pageCount: 15,
            spokenWords: 6000,
            addedAt: 1,
            favourite: false,
            categories: ["cs.CL"],
            bodyRevision: "2",
        };
        const pushed: LibraryItem = { ...stored, coverUri: null, folderId: "f1", favourite: true };
        expect(mergeItemPush(stored, pushed)).toEqual({
            ...stored,
            folderId: "f1",
            favourite: true,
        });
        expect(mergeItemPush(null, pushed)).toEqual(pushed);
    });
});
