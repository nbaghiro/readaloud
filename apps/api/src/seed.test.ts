import { and, eq, isNull } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { accounts, db, records } from "./db.ts";
import { entitlementFor, seed, stableId } from "./seed.ts";
import { TEST_ACCOUNTS } from "./test-accounts.ts";
import { call, newAddress } from "./testing.ts";
import { createSession } from "./accounts.ts";

const DAY = 86_400_000;
const mei = TEST_ACCOUNTS.find((account) => account.email === "mei.sato@example.org");
const leo = TEST_ACCOUNTS.find((account) => account.email === "leo.martin@example.org");

async function live(accountId: string) {
    return db
        .select()
        .from(records)
        .where(and(eq(records.accountId, accountId), isNull(records.deletedAt)));
}

describe("the seed", () => {
    test("makes ids that are stable UUIDs", () => {
        expect(stableId("a", "b")).toBe(stableId("a", "b"));
        expect(stableId("a", "b")).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
    });

    test("sets plans relative to now", () => {
        const now = 1000 * DAY;
        const [amara, daniel] = TEST_ACCOUNTS;
        if (!amara || !daniel || !mei) throw new Error("missing test accounts");
        expect(entitlementFor(amara, now)).toMatchObject({
            state: "trial",
            trialStartedAt: now - 2 * DAY,
            expiresAt: now + 5 * DAY,
        });
        expect(entitlementFor(daniel, now).state).toBe("active");
        expect(entitlementFor(mei, now)).toMatchObject({
            state: "expired",
            expiresAt: now - 3 * DAY,
        });
    });

    test("creates a regular account with its library, and puts it back when run again", async () => {
        if (!mei || !leo) throw new Error("missing test accounts");
        await seed([mei, leo]);
        const [row] = await db.select().from(accounts).where(eq(accounts.email, mei.email));
        if (!row) throw new Error("not seeded");
        const first = await live(row.id);
        const kinds = first.map((r) => r.kind).sort();
        expect(kinds.filter((k) => k === "item")).toHaveLength(4);
        expect(kinds.filter((k) => k === "folder")).toHaveLength(2);
        expect(kinds).toContain("note");
        expect(kinds).toContain("settings");

        const { token } = await createSession(row.id);
        const headers = { "x-forwarded-for": newAddress() };
        const plan = await call("GET", "/v1/entitlement", { token, headers });
        expect(plan.body.state).toBe("expired");
        const pulled = await call("GET", "/v1/library/changes", { token });
        const cursor = String(pulled.body.cursor);
        const item = first.find((r) => r.kind === "item");
        const doc = await call("GET", `/v1/documents/${item?.id}`, { token });
        expect(String(doc.body.cover?.uri)).toMatch(/\/v1\/files\/.+\/cover\.webp$/);

        // A folder made on the phone is removed by the next seed, with a tombstone.
        const folder = { id: "phone-folder", name: "Mine", position: 9 };
        await call("POST", "/v1/library/changes", {
            token,
            json: {
                records: [
                    { kind: "folder", id: folder.id, updatedAt: 1, deletedAt: null, data: folder },
                ],
            },
        });
        const [again] = await seed([mei]);
        expect(again?.removed).toBe(1);
        const second = await live(row.id);
        expect(second.map((r) => `${r.kind}:${r.id}`).sort()).toEqual(
            first.map((r) => `${r.kind}:${r.id}`).sort(),
        );
        const changes = await call("GET", `/v1/library/changes?cursor=${cursor}`, { token });
        const gone = changes.body.records as unknown as { id: string; deletedAt: number | null }[];
        expect(gone.find((r) => r.id === folder.id)?.deletedAt).not.toBe(null);
    });
});
