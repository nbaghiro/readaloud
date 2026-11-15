import { timingSafeEqual } from "node:crypto";
import { advanceEntitlement, TRIAL_DAYS } from "@readaloud/core/plan";
import type { Entitlement } from "@readaloud/core/purchases";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { requireAccount } from "./accounts.ts";
import { accounts, db, entitlements, type Db, type Tx } from "./db.ts";
import { ApiError, body, devRoutes, log } from "./http.ts";
import { applyEvent, RevenueCatEvent } from "./revenuecat.ts";

/**
 * The server's mirror of each account's plan. RevenueCat's webhook keeps it in step with the store;
 * in development, without a store, the app's purchase stand-in writes it through a dev route. Ingest
 * reads it to enforce the free plan's document limit.
 */

const DAY = 86_400_000;

export const FREE: Entitlement = {
    state: "free",
    productId: null,
    expiresAt: null,
    willRenew: false,
    trialStartedAt: null,
};

export function periodMs(productId: string | null): number {
    return productId !== null && /month/i.test(productId) ? 30 * DAY : 365 * DAY;
}

type Row = typeof entitlements.$inferSelect;

function fromRow(row: Row | undefined): Entitlement {
    if (row === undefined) return FREE;
    return {
        state: row.state,
        productId: row.productId,
        expiresAt: row.expiresAt,
        willRenew: row.willRenew,
        trialStartedAt: row.trialStartedAt,
    };
}

export async function writeEntitlement(
    tx: Db | Tx,
    accountId: string,
    entitlement: Entitlement,
): Promise<void> {
    const values = { ...entitlement, updatedAt: new Date() };
    await tx
        .insert(entitlements)
        .values({ accountId, ...values })
        .onConflictDoUpdate({ target: entitlements.accountId, set: values });
}

/** The account's entitlement now: a period that has ended moves on, and that is saved. */
export async function readEntitlement(
    tx: Db | Tx,
    accountId: string,
    now = Date.now(),
): Promise<Entitlement> {
    const [row] = await tx.select().from(entitlements).where(eq(entitlements.accountId, accountId));
    const stored = fromRow(row);
    const current = advanceEntitlement(stored, now, periodMs);
    if (current !== stored) await writeEntitlement(tx, accountId, current);
    return current;
}

export const entitlementRoutes = new Hono();

entitlementRoutes.get("/v1/entitlement", async (c) => {
    const account = await requireAccount(c);
    return c.json(await readEntitlement(db, account.id));
});

/**
 * The store stand-in for development builds without a RevenueCat key: a purchase starts the free
 * trial the first time and a paid period after that, as the store's introductory offer does.
 */
entitlementRoutes.post("/v1/entitlement/dev-purchase", async (c) => {
    if (!devRoutes) throw new ApiError(404, "not_found", "Not found.");
    const account = await requireAccount(c);
    const input = await body(
        c,
        z.object({ productId: z.string().min(1).max(200), period: z.enum(["month", "year"]) }),
    );
    const current = await readEntitlement(db, account.id);
    if (current.state === "trial" || current.state === "active") return c.json(current);
    const now = Date.now();
    const next: Entitlement =
        current.trialStartedAt === null
            ? {
                  state: "trial",
                  productId: input.productId,
                  trialStartedAt: now,
                  expiresAt: now + TRIAL_DAYS * DAY,
                  willRenew: true,
              }
            : {
                  state: "active",
                  productId: input.productId,
                  trialStartedAt: current.trialStartedAt,
                  expiresAt: now + (input.period === "year" ? 365 : 30) * DAY,
                  willRenew: true,
              };
    await writeEntitlement(db, account.id, next);
    return c.json(next);
});

function authorised(header: string | undefined): boolean {
    const expected = process.env.REVENUECAT_WEBHOOK_AUTH ?? "";
    if (!expected || !header) return false;
    const a = Buffer.from(header);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
}

entitlementRoutes.post("/v1/webhooks/revenuecat", async (c) => {
    if (!authorised(c.req.header("authorization"))) {
        throw new ApiError(401, "unauthorized", "Not authorised.");
    }
    const { event } = await body(c, z.object({ event: RevenueCatEvent }));
    const id = z.uuid().safeParse(event.app_user_id);
    if (!id.success) return c.json({ ok: true, applied: false });
    const [account] = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.id, id.data));
    if (!account) return c.json({ ok: true, applied: false });
    const applied = await db.transaction(async (tx) => {
        const next = applyEvent(await readEntitlement(tx, account.id), event);
        if (next === null) return false;
        await writeEntitlement(tx, account.id, next);
        return true;
    });
    log("info", "revenuecat event", { type: event.type, applied });
    return c.json({ ok: true, applied });
});
