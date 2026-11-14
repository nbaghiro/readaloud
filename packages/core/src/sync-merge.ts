import type { LibraryItem, SyncRecord } from "./library-sync.ts";

/** Records per pull page. */
export const PULL_PAGE_SIZE = 200;

/** Last writer wins: a record replaces the stored one unless the stored one is newer. */
export function acceptsIncoming(
    storedUpdatedAt: number | null,
    incomingUpdatedAt: number,
): boolean {
    return storedUpdatedAt === null || incomingUpdatedAt >= storedUpdatedAt;
}

/** A row changed here since the service last confirmed it. */
export function needsPush(updatedAt: number, syncedAt: number | null): boolean {
    return syncedAt === null || updatedAt > syncedAt;
}

/**
 * The item the server keeps after a push: the person's fields from the push, everything else from
 * what it already holds.
 */
export function mergeItemPush(stored: LibraryItem | null, incoming: LibraryItem): LibraryItem {
    if (stored === null) return incoming;
    return { ...stored, folderId: incoming.folderId, favourite: incoming.favourite };
}

export function recordKey(record: Pick<SyncRecord, "kind" | "id">): string {
    return `${record.kind}:${record.id}`;
}

/** The newest version of each record, for a push batch that changed one row twice. */
export function latestPerRecord(records: readonly SyncRecord[]): SyncRecord[] {
    const byKey = new Map<string, SyncRecord>();
    for (const record of records) {
        const key = recordKey(record);
        const stored = byKey.get(key);
        if (stored === undefined || acceptsIncoming(stored.updatedAt, record.updatedAt)) {
            byKey.set(key, record);
        }
    }
    return [...byKey.values()];
}
