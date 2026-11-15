import { DOCUMENT_MODEL_VERSION, type Document } from "@readaloud/core/document";
import { documentFromText } from "@readaloud/core/paste";
import { describe, expect, test } from "vitest";
import { db } from "./db.ts";
import { storeDocument } from "./documents.ts";
import { writeEntitlement } from "./entitlement.ts";
import { writeRecord } from "./library.ts";
import { itemFor } from "@readaloud/core/library-item";
import { call, newAccount } from "./testing.ts";

function pasted(text: string): Document {
    return documentFromText(text, { id: "local", title: text.slice(0, 20) });
}

function arxiv(arxivId: string): Document {
    const doc = pasted(`Paper ${arxivId}. It has one more sentence.`);
    return {
        ...doc,
        source: {
            kind: "arxiv",
            arxivId,
            version: "v1",
            htmlUrl: `https://arxiv.org/html/${arxivId}`,
            license: "cc-by-4.0",
            categories: ["cs.LG"],
        },
    } as Document;
}

describe("adding a document", () => {
    test("stores it, adds the item through sync and serves the body", async () => {
        const { token } = await newAccount();
        const added = await call("POST", "/v1/documents", {
            token,
            json: { document: pasted("Attention lets each token look at every other token.") },
        });
        expect(added.status).toBe(200);
        const id = String(added.body.item?.id);
        const pulled = await call("GET", "/v1/library/changes", { token });
        expect(pulled.body.records?.[0]).toMatchObject({ kind: "item", id });
        const body = await call(
            "GET",
            `/v1/documents/${id}?modelVersion=${DOCUMENT_MODEL_VERSION}`,
            {
                token,
            },
        );
        expect(body.body.id).toBe(id);
        const newer = await call("GET", `/v1/documents/${id}?modelVersion=999`, { token });
        expect(newer.status).toBe(426);
        const someoneElse = await newAccount();
        const hidden = await call("GET", `/v1/documents/${id}`, { token: someoneElse.token });
        expect(hidden.status).toBe(404);
    });

    test("finds an arXiv paper already in the library instead of adding it again", async () => {
        const { token } = await newAccount();
        const one = await call("POST", "/v1/documents", {
            token,
            json: { document: arxiv("2401.04088") },
        });
        const two = await call("POST", "/v1/documents", {
            token,
            json: { document: arxiv("2401.04088") },
        });
        expect(two.body.item?.id).toBe(one.body.item?.id);
    });

    test("a free account stops at three papers, a trial doesn't", async () => {
        const { token, accountId } = await newAccount();
        for (const n of [1, 2, 3]) {
            const res = await call("POST", "/v1/documents", {
                token,
                json: { document: arxiv(`2401.0000${n}`) },
            });
            expect(res.status).toBe(200);
        }
        const fourth = await call("POST", "/v1/documents", {
            token,
            json: { document: arxiv("2401.00004") },
        });
        expect(fourth.status).toBe(402);
        expect(fourth.body.code).toBe("plan_limit");
        await writeEntitlement(db, accountId, {
            state: "trial",
            productId: "yearly",
            expiresAt: Date.now() + 86_400_000,
            willRenew: true,
            trialStartedAt: Date.now(),
        });
        const again = await call("POST", "/v1/documents", {
            token,
            json: { document: arxiv("2401.00004") },
        });
        expect(again.status).toBe(200);
    });
});

describe("files", () => {
    test("asset refs become URLs, and the files load without a session", async () => {
        const { token, accountId } = await newAccount();
        const id = crypto.randomUUID();
        const doc = {
            ...pasted("A page with a cover."),
            cover: { uri: "asset:cover.webp", width: 10, height: 14 },
        };
        await db.transaction(async (tx) => {
            await storeDocument(
                tx,
                accountId,
                id,
                doc,
                new Map([["cover.webp", Buffer.from("webp")]]),
            );
            await writeRecord(tx, accountId, {
                kind: "item",
                id,
                updatedAt: 1,
                deletedAt: null,
                data: itemFor({ ...doc, id }, id, 1),
            });
        });
        const url = `http://api.test/v1/files/${id}/cover.webp`;
        const pulled = await call("GET", "/v1/library/changes", { token });
        expect(pulled.body.records?.[0]?.data?.coverUri).toBe(url);
        const body = await call("GET", `/v1/documents/${id}`, { token });
        expect(body.body.cover?.uri).toBe(url);
        const file = await call("GET", `/v1/files/${id}/cover.webp`);
        expect(file.status).toBe(200);
        expect(file.headers.get("content-type")).toBe("image/webp");
        expect((await call("GET", `/v1/files/${id}/../secret`)).status).toBe(404);
    });
});
