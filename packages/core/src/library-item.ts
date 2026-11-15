import type { Document } from "./document.ts";
import type { LibraryItem } from "./library-sync.ts";
import { documentWords } from "./progress.ts";
import { withDefaults } from "./reading-settings.ts";
import { defaultSelection } from "./sections.ts";

/**
 * The library item the server keeps for a document it has just stored. The person's own fields
 * (folder, favourite) start empty; everything else comes from the document.
 */
export function itemFor(doc: Document, documentId: string, addedAt: number): LibraryItem {
    return {
        id: documentId,
        title: doc.title,
        byline: doc.byline,
        sourceKind: doc.source.kind,
        arxivId: doc.source.kind === "arxiv" ? doc.source.arxivId : null,
        folderId: null,
        coverUri: doc.cover?.uri ?? null,
        pageCount: doc.pageCount,
        spokenWords: documentWords(doc, defaultSelection(doc), withDefaults(null).skip),
        addedAt,
        favourite: false,
        categories: doc.source.kind === "arxiv" ? doc.source.categories : [],
        bodyRevision: bodyRevision(doc),
    };
}

/**
 * Changes whenever the stored body would read differently: the document model version and, for
 * arXiv, the paper's version.
 */
export function bodyRevision(doc: Document): string {
    const version = doc.source.kind === "arxiv" ? (doc.source.version ?? "") : "";
    return `${doc.modelVersion}${version}`;
}
