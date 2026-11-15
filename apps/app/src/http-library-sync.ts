import type { Document } from "@readaloud/core/document";
import type {
    LibraryItem,
    LibrarySyncService,
    PullResult,
    PushResult,
} from "@readaloud/core/library-sync";
import { request } from "./api.ts";

/** The library through the API: changes since a cursor, pushes, and document bodies. */
export const httpLibrarySync: LibrarySyncService = {
    pull: (cursor) =>
        request<PullResult>(
            "GET",
            `/v1/library/changes${cursor === null ? "" : `?cursor=${encodeURIComponent(cursor)}`}`,
        ),

    push: (records) => request<PushResult>("POST", "/v1/library/changes", { json: { records } }),

    getDocument: (id, options) =>
        request<Document>(
            "GET",
            `/v1/documents/${encodeURIComponent(id)}?modelVersion=${options.modelVersion}`,
        ),
};

/**
 * Stores a document parsed on the phone and adds it to the library; the item reaches the phone
 * through the next pull. Rejects with `plan_limit` when the plan has no room, and resolves with
 * the item already there when the library holds the same arXiv paper.
 */
export async function addDocument(document: Document, signal?: AbortSignal): Promise<LibraryItem> {
    const result = await request<{ item: LibraryItem }>("POST", "/v1/documents", {
        json: { document },
        ...(signal === undefined ? {} : { signal }),
    });
    return result.item;
}
