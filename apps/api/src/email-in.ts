import { randomBytes } from "node:crypto";
import { forwardingLocalPart } from "@readaloud/core/email-address";
import type { EmailInAddress } from "@readaloud/core/email-in";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { requireAccount, type AccountRow } from "./accounts.ts";
import { accounts, db } from "./db.ts";

/**
 * The forwarding address. Nothing receives mail yet, so `receiving` is false and the app says so.
 * EMAIL_IN_DOMAIN is a placeholder until the app has its own domain.
 */

const domain = process.env.EMAIL_IN_DOMAIN ?? "inbox.example.com";

function addressOf(account: AccountRow): EmailInAddress {
    return {
        address: `${account.emailInLocal}@${domain}`,
        allowedSenders: [account.email],
        receiving: false,
    };
}

export const emailInRoutes = new Hono();

emailInRoutes.get("/v1/email-in", async (c) => c.json(addressOf(await requireAccount(c))));

emailInRoutes.post("/v1/email-in/rotate", async (c) => {
    const account = await requireAccount(c);
    const local = forwardingLocalPart(randomBytes(8).toString("hex"), account.name);
    const [updated] = await db
        .update(accounts)
        .set({ emailInLocal: local })
        .where(eq(accounts.id, account.id))
        .returning();
    return c.json(addressOf(updated ?? account));
});
