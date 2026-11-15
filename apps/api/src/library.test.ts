import { describe, expect, test } from "vitest";
import { call, newAccount } from "./testing.ts";

const folder = (id: string, name: string, updatedAt: number, deletedAt: number | null = null) => ({
    kind: "folder",
    id,
    updatedAt,
    deletedAt,
    data: { id, name, position: 0 },
});

describe("library sync", () => {
    test("pushes records and pulls them back in order, deletions included", async () => {
        const { token } = await newAccount();
        const first = await call("GET", "/v1/library/changes", { token });
        expect(first.body).toEqual({ records: [], cursor: "0", more: false });

        const pushed = await call("POST", "/v1/library/changes", {
            token,
            json: { records: [folder("f1", "Reading", 10), folder("f2", "Thesis", 10)] },
        });
        expect(pushed.body).toEqual({ rejected: [] });
        const all = await call("GET", "/v1/library/changes", { token });
        expect(all.body.records?.[1]?.data?.name).toBe("Thesis");
        const cursor = String(all.body.cursor);

        await call("POST", "/v1/library/changes", {
            token,
            json: { records: [folder("f1", "Reading", 20, 20)] },
        });
        const since = await call("GET", `/v1/library/changes?cursor=${cursor}`, { token });
        expect(since.body.records?.[0]).toMatchObject({ id: "f1", deletedAt: 20 });
    });

    test("keeps the newer version and rejects an older push", async () => {
        const { token } = await newAccount();
        await call("POST", "/v1/library/changes", {
            token,
            json: { records: [folder("f", "New", 50)] },
        });
        const older = await call("POST", "/v1/library/changes", {
            token,
            json: { records: [folder("f", "Old", 40)] },
        });
        expect(older.body).toEqual({ rejected: [{ kind: "folder", id: "f" }] });
    });

    test("rejects items the server didn't make and a cursor it can't use", async () => {
        const { token } = await newAccount();
        const item = { kind: "item", id: "x", updatedAt: 1, deletedAt: null, data: { id: "x" } };
        const pushed = await call("POST", "/v1/library/changes", {
            token,
            json: { records: [item] },
        });
        expect(pushed.body).toEqual({ rejected: [{ kind: "item", id: "x" }] });
        const ahead = await call("GET", "/v1/library/changes?cursor=99", { token });
        expect(ahead.status).toBe(409);
        expect(ahead.body.code).toBe("conflict");
    });

    test("refuses a caller with no session", async () => {
        const res = await call("GET", "/v1/library/changes");
        expect(res.status).toBe(401);
        expect(res.body.code).toBe("unauthorized");
    });
});
