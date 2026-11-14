import { DOCUMENT_MODEL_VERSION, type Document } from "@readaloud/core/document";
import { sentenceAtFraction, timeline } from "@readaloud/core/progress";
import { sentenceIndex } from "@readaloud/core/reading-order";
import { ServiceError, toServiceError } from "@readaloud/core/service-error";
import { Directory, File, Paths } from "expo-file-system";
import { useEffect, useState } from "react";
import { backend } from "./backend.ts";
import { bodyRevisions, libraryAccount, progressFor, saveProgress, setBody } from "./library.ts";
import { readSettings } from "./settings.ts";
import { toStorageError } from "./storage-error.ts";

/**
 * Document bodies, saved the first time each is opened as
 * `library/<accountId>/<documentId>/document.json` in the document directory.
 */

const MEMORY_LIMIT = 4;
const memory = new Map<string, Document>();

function remember(key: string, doc: Document): void {
    memory.delete(key);
    memory.set(key, doc);
    while (memory.size > MEMORY_LIMIT) {
        const oldest = memory.keys().next().value;
        if (oldest === undefined) break;
        memory.delete(oldest);
    }
}

export function documentFile(accountId: string, documentId: string): File {
    return new File(Paths.document, "library", accountId, documentId, "document.json");
}

/** A saved body made by an older parser is fetched again; progress then maps by fraction. */
function keepProgressValid(documentId: string, doc: Document): void {
    const progress = progressFor(documentId);
    if (progress?.at == null || sentenceIndex(doc).has(progress.at.sentenceId)) return;
    const line = timeline(doc, progress.sections, readSettings().skip);
    saveProgress(documentId, { at: sentenceAtFraction(line, progress.fraction) });
}

export async function loadDocument(documentId: string): Promise<Document> {
    const accountId = libraryAccount();
    if (accountId === null) throw new ServiceError("unauthorized", "Sign in to open this paper.");
    const key = `${accountId}/${documentId}`;
    const cached = memory.get(key);
    if (cached !== undefined) {
        remember(key, cached);
        return cached;
    }
    const file = documentFile(accountId, documentId);
    const revisions = bodyRevisions(documentId);
    // A body the server has parsed again since it was saved is fetched again.
    const current = revisions === null || revisions.saved === revisions.current;
    if (file.exists && current) {
        try {
            const saved = JSON.parse(await file.text()) as Document;
            if (saved.modelVersion === DOCUMENT_MODEL_VERSION) {
                remember(key, saved);
                return saved;
            }
        } catch {
            // An unreadable file is fetched again below.
        }
    }
    const doc = await backend.library.getDocument(documentId, {
        modelVersion: DOCUMENT_MODEL_VERSION,
    });
    if (doc.modelVersion !== DOCUMENT_MODEL_VERSION) {
        throw new ServiceError(
            "needs_update",
            "This paper needs a newer version of the app. Update it from the App Store to open it.",
        );
    }
    try {
        file.parentDirectory.create({ intermediates: true, idempotent: true });
        file.write(JSON.stringify(doc));
        setBody(documentId, file.uri, doc.modelVersion, revisions?.current ?? null);
    } catch (error) {
        throw toStorageError(error);
    }
    keepProgressValid(documentId, doc);
    remember(key, doc);
    return doc;
}

export type DocumentState =
    | { state: "loading" }
    | { state: "ready"; document: Document }
    | { state: "error"; error: ServiceError };

/** Loads a paper's body for the reader; `retry` tries again after an error. */
export function useDocument(documentId: string): DocumentState & { retry: () => void } {
    const [attempt, setAttempt] = useState(0);
    const key = `${documentId}#${attempt}`;
    const [result, setResult] = useState<{ key: string; state: DocumentState } | null>(null);
    useEffect(() => {
        let live = true;
        loadDocument(documentId).then(
            (document) => {
                if (live) setResult({ key, state: { state: "ready", document } });
            },
            (error: unknown) => {
                if (live)
                    setResult({ key, state: { state: "error", error: toServiceError(error) } });
            },
        );
        return () => {
            live = false;
        };
    }, [documentId, key]);
    const state: DocumentState = result?.key === key ? result.state : { state: "loading" };
    return { ...state, retry: () => setAttempt((n) => n + 1) };
}

/** Removes one saved body, or every body for an account when no document is given. */
export function deleteDocumentFiles(accountId: string, documentId?: string): void {
    for (const key of [...memory.keys()]) {
        if (key.startsWith(`${accountId}/${documentId ?? ""}`)) memory.delete(key);
    }
    const directory =
        documentId === undefined
            ? new Directory(Paths.document, "library", accountId)
            : new Directory(Paths.document, "library", accountId, documentId);
    if (directory.exists) directory.delete();
}

/** Removes every saved body for every account: "Reset to fixtures". */
export function deleteAllDocumentFiles(): void {
    memory.clear();
    const directory = new Directory(Paths.document, "library");
    if (directory.exists) directory.delete();
}
