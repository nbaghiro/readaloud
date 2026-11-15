import { createHash } from "node:crypto";
import { DOCUMENT_MODEL_VERSION, type Document } from "@readaloud/core/document";
import { itemFor } from "@readaloud/core/library-item";
import type { LibraryItem } from "@readaloud/core/library-sync";
import { canAddDocument, effectiveState, FREE_DOCUMENT_LIMIT } from "@readaloud/core/plan";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireAccount } from "./accounts.ts";
import { documentWithUrls, itemWithUrls } from "./assets.ts";
import { db, documents, type Tx } from "./db.ts";
import { readEntitlement } from "./entitlement.ts";
import { ApiError, body } from "./http.ts";
import { liveItems, storedRecord, writeRecord } from "./library.ts";
import { get, keys, put } from "./storage.ts";

/**
 * Document bodies. Papers are fetched and parsed on the phone for now; the phone sends the parsed
 * document here, and the server stores it and adds the library item, so it reaches every device
 * through library sync. Covers and figures the server holds are served from `/v1/files`.
 */

export const MAX_DOCUMENT_BYTES = 24 * 1024 * 1024;

const MESSAGES = {
    planLimit: `Your plan includes ${FREE_DOCUMENT_LIMIT} papers. Start a plan to add more.`,
    gone: "This paper is no longer in your library.",
    update: "This paper needs a newer version of the app. Update it from the App Store to open it.",
};

export function contentHash(body: string, files: ReadonlyMap<string, Buffer>): string {
    const hash = createHash("sha256").update(body);
    for (const [name, data] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
        hash.update(name).update(data);
    }
    return hash.digest("hex");
}

/**
 * Stores a document's body and files under `id`, unless the same content is already stored there.
 * The body keeps `asset:` refs; they become URLs when it's served.
 */
export async function storeDocument(
    tx: Tx,
    accountId: string,
    id: string,
    doc: Document,
    files: ReadonlyMap<string, Buffer> = new Map(),
): Promise<void> {
    const json = JSON.stringify({ ...doc, id });
    const hash = contentHash(json, files);
    const [existing] = await tx.select().from(documents).where(eq(documents.id, id));
    if (existing && existing.accountId !== accountId) throw new Error(`Document ${id} is taken`);
    if (existing?.contentHash !== hash) {
        for (const [name, data] of files) await put(keys.file(id, name), data, contentType(name));
        await put(keys.body(id), json, "application/json");
    }
    const values = {
        arxivId: doc.source.kind === "arxiv" ? doc.source.arxivId : null,
        modelVersion: doc.modelVersion,
        contentHash: hash,
    };
    await tx
        .insert(documents)
        .values({ id, accountId, ...values })
        .onConflictDoUpdate({ target: documents.id, set: values });
}

function contentType(name: string): string {
    if (name.endsWith(".webp")) return "image/webp";
    if (name.endsWith(".png")) return "image/png";
    if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
    if (name.endsWith(".svg")) return "image/svg+xml";
    return "application/octet-stream";
}

const IncomingDocument = z.looseObject({
    id: z.string(),
    modelVersion: z.number().int(),
    title: z.string().min(1).max(2000),
    byline: z.string().max(4000),
    source: z.looseObject({ kind: z.enum(["arxiv", "paste", "url", "doi", "pdf", "scan"]) }),
    sections: z.array(z.looseObject({ id: z.string(), title: z.string() })),
    cover: z.looseObject({ uri: z.string() }).nullable(),
    pageCount: z.number().int().nullable(),
});

export const documentRoutes = new Hono();

documentRoutes.post(
    "/v1/documents",
    bodyLimit({
        maxSize: MAX_DOCUMENT_BYTES,
        onError: (c) =>
            c.json({ code: "invalid", message: "This paper is too large to add." }, 413),
    }),
    async (c) => {
        const account = await requireAccount(c);
        const input = await body(c, z.object({ document: IncomingDocument }));
        const doc = input.document as unknown as Document;
        if (doc.modelVersion !== DOCUMENT_MODEL_VERSION) {
            throw new ApiError(426, "needs_update", MESSAGES.update);
        }
        const item = await db.transaction(async (tx): Promise<LibraryItem> => {
            const items = await liveItems(tx, account.id);
            const arxivId = doc.source.kind === "arxiv" ? doc.source.arxivId : null;
            // A paper already in the library is found again rather than added twice.
            const existing = arxivId === null ? null : items.find((i) => i.arxivId === arxivId);
            if (existing) return existing;
            const state = effectiveState(await readEntitlement(tx, account.id), Date.now());
            if (!canAddDocument(state, items.length)) {
                throw new ApiError(402, "plan_limit", MESSAGES.planLimit);
            }
            const id = crypto.randomUUID();
            await storeDocument(tx, account.id, id, doc);
            const now = Date.now();
            const created = itemFor({ ...doc, id }, id, now);
            await writeRecord(tx, account.id, {
                kind: "item",
                id,
                updatedAt: now,
                deletedAt: null,
                data: created,
            });
            return created;
        });
        return c.json({ item: itemWithUrls(item) });
    },
);

documentRoutes.get("/v1/documents/:id", async (c) => {
    const account = await requireAccount(c);
    const id = c.req.param("id");
    const wanted = Number(c.req.query("modelVersion") ?? DOCUMENT_MODEL_VERSION);
    const valid = z.uuid().safeParse(id).success;
    const [row] = valid
        ? await db
              .select()
              .from(documents)
              .where(and(eq(documents.id, id), eq(documents.accountId, account.id)))
        : [];
    const item = row ? await storedRecord(db, account.id, "item", id) : null;
    if (!row || item === null || item.deletedAt !== null) {
        throw new ApiError(404, "not_found", MESSAGES.gone);
    }
    if (row.modelVersion !== wanted) throw new ApiError(426, "needs_update", MESSAGES.update);
    const stored = await get(keys.body(id));
    if (stored === null) throw new ApiError(404, "not_found", MESSAGES.gone);
    const doc = JSON.parse(stored.data.toString("utf8")) as Document;
    return c.json(documentWithUrls({ ...doc, id }));
});

/**
 * A document's cover or figure. Document ids are random UUIDs that only the account's own library
 * holds, so these load without a session, as images in the app need; they never change once
 * written, so they're cached for good.
 */
documentRoutes.get("/v1/files/:id/:name", async (c) => {
    const id = c.req.param("id");
    const name = c.req.param("name");
    if (!z.uuid().safeParse(id).success || !/^[\w.-]{1,120}$/.test(name)) {
        throw new ApiError(404, "not_found", "Not found.");
    }
    const file = await get(keys.file(id, name));
    if (file === null) throw new ApiError(404, "not_found", "Not found.");
    return c.body(new Uint8Array(file.data), 200, {
        "content-type": file.contentType,
        "cache-control": "public, max-age=31536000, immutable",
    });
});
