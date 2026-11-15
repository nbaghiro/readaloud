import { and, eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { db, suggestionSignals } from "./db.ts";
import { writeRecord } from "./library.ts";
import { SUGGESTION_CATALOGUE } from "./suggestion-catalogue.ts";
import { call, newAccount, type Loose } from "./testing.ts";

const idsOf = (body: Loose): string[] =>
    (body.suggestions as unknown as { id: string }[]).map((s) => s.id);

async function addItem(accountId: string, arxivId: string, categories: string[]): Promise<void> {
    const id = crypto.randomUUID();
    await db.transaction((tx) =>
        writeRecord(tx, accountId, {
            kind: "item",
            id,
            updatedAt: 1,
            deletedAt: null,
            data: {
                id,
                title: arxivId,
                byline: "",
                sourceKind: "arxiv",
                arxivId,
                folderId: null,
                coverUri: null,
                pageCount: null,
                spokenWords: 100,
                addedAt: 1,
                favourite: false,
                categories,
                bodyRevision: "1",
            },
        }),
    );
}

describe("suggestions", () => {
    test("suggest well-known papers to an empty library and count what was shown", async () => {
        const { token, accountId } = await newAccount();
        const reply = await call("GET", "/v1/suggestions?limit=3", { token });
        expect(reply.status).toBe(200);
        expect(idsOf(reply.body)).toHaveLength(3);
        expect(reply.body.suggestions?.[0]).toMatchObject({
            id: "1706.03762",
            title: "Attention Is All You Need",
            year: 2017,
        });
        await call("GET", "/v1/suggestions?limit=3", { token });
        const [row] = await db
            .select()
            .from(suggestionSignals)
            .where(
                and(
                    eq(suggestionSignals.accountId, accountId),
                    eq(suggestionSignals.arxivId, "1706.03762"),
                ),
            );
        expect(row?.shownCount).toBe(2);
    });

    test("leave out papers in the library and follow their categories", async () => {
        const { token, accountId } = await newAccount();
        await addItem(accountId, "1706.03762", ["cs.CL", "cs.LG"]);
        await addItem(accountId, "math/0211159", ["math.DG"]);
        const reply = await call("GET", `/v1/suggestions?limit=${SUGGESTION_CATALOGUE.length}`, {
            token,
        });
        const ids = idsOf(reply.body);
        expect(ids).not.toContain("1706.03762");
        expect(ids).not.toContain("math/0211159");
        expect(reply.body.suggestions?.[0]?.reason).toMatch(/like papers in your library$/);
    });

    test("stop suggesting a dismissed or added paper, old-style ids included", async () => {
        const { token } = await newAccount();
        const dismissed = await call("POST", "/v1/suggestions/1706.03762/dismiss", { token });
        expect(dismissed.status).toBe(204);
        const added = await call(
            "POST",
            `/v1/suggestions/${encodeURIComponent("math/0303109")}/add`,
            {
                token,
            },
        );
        expect(added.status).toBe(204);
        const reply = await call("GET", `/v1/suggestions?limit=20`, { token });
        expect(idsOf(reply.body)).not.toContain("1706.03762");
        const all = await call("GET", `/v1/suggestions?limit=${SUGGESTION_CATALOGUE.length}`, {
            token,
        });
        expect(idsOf(all.body)).not.toContain("math/0303109");
        expect(idsOf(all.body)).toHaveLength(SUGGESTION_CATALOGUE.length - 2);
    });

    test("refuse papers that aren't in the catalogue, and callers without a session", async () => {
        const { token } = await newAccount();
        const unknown = await call("POST", "/v1/suggestions/9999.99999/dismiss", { token });
        expect(unknown.status).toBe(404);
        const signedOut = await call("GET", "/v1/suggestions");
        expect(signedOut.status).toBe(401);
    });
});
