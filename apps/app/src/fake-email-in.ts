import { forwardingLocalPart } from "@readaloud/core/email-address";
import type { EmailInAddress, EmailInService } from "@readaloud/core/email-in";
import type { SQLiteDatabase } from "expo-sqlite";
import { BRAND } from "./brand.ts";
import { authorize, call } from "./fake-server.ts";
import { newId } from "./ids.ts";

/** The forwarding address. Nothing receives mail yet, so `receiving` is always false. */

async function addressFor(
    db: SQLiteDatabase,
    accountId: string,
    email: string,
): Promise<EmailInAddress> {
    const row = await db.getFirstAsync<{ email_in_local: string }>(
        "SELECT email_in_local FROM server_accounts WHERE id = ?",
        accountId,
    );
    return {
        address: `${row?.email_in_local ?? "reader"}@${BRAND.emailInDomain}`,
        allowedSenders: [email],
        receiving: false,
    };
}

export const fakeEmailIn: EmailInService = {
    getAddress: () =>
        call(async (db) => {
            const caller = await authorize(db);
            return addressFor(db, caller.accountId, caller.email);
        }),

    rotate: () =>
        call(async (db) => {
            const caller = await authorize(db);
            await db.runAsync(
                "UPDATE server_accounts SET email_in_local = ?, updated_at = ? WHERE id = ?",
                forwardingLocalPart(newId(), caller.name),
                Date.now(),
                caller.accountId,
            );
            return addressFor(db, caller.accountId, caller.email);
        }),
};
