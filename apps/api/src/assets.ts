import type { Document, ImageRef } from "@readaloud/core/document";
import type { LibraryItem } from "@readaloud/core/library-sync";

/**
 * Stored documents refer to their own files as `asset:<name>`. Before a body or an item leaves the
 * server those refs become URLs the app can load, under PUBLIC_API_URL, so the stored data doesn't
 * depend on where the API is reached from.
 */

export const ASSET_PREFIX = "asset:";

export function publicApiUrl(env: NodeJS.ProcessEnv = process.env): string {
    return (env.PUBLIC_API_URL ?? `http://localhost:${env.PORT ?? 8150}`).replace(/\/$/, "");
}

export function assetUrl(documentId: string, uri: string): string {
    if (!uri.startsWith(ASSET_PREFIX)) return uri;
    const name = encodeURIComponent(uri.slice(ASSET_PREFIX.length));
    return `${publicApiUrl()}/v1/files/${documentId}/${name}`;
}

function image(documentId: string, ref: ImageRef | null): ImageRef | null {
    return ref === null ? null : { ...ref, uri: assetUrl(documentId, ref.uri) };
}

export function documentWithUrls(doc: Document): Document {
    return {
        ...doc,
        cover: image(doc.id, doc.cover),
        sections: doc.sections.map((section) => ({
            ...section,
            blocks: section.blocks.map((block) =>
                block.type === "figure" ? { ...block, image: image(doc.id, block.image) } : block,
            ),
        })),
    };
}

export function itemWithUrls(item: LibraryItem): LibraryItem {
    return item.coverUri === null ? item : { ...item, coverUri: assetUrl(item.id, item.coverUri) };
}
