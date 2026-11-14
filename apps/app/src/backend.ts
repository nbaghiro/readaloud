import type { AccountService } from "@readaloud/core/account";
import type { EmailInService } from "@readaloud/core/email-in";
import type { IngestService } from "@readaloud/core/ingest";
import type { LibrarySyncService } from "@readaloud/core/library-sync";
import type { NarrationService } from "@readaloud/core/narration";
import { effectiveState } from "@readaloud/core/plan";
import type { PurchasesService } from "@readaloud/core/purchases";
import type { VoicesService } from "@readaloud/core/voices";
import { DEV_CODE, fakeAccount } from "./fake-account.ts";
import { fakeEmailIn } from "./fake-email-in.ts";
import { createFakeIngest } from "./fake-ingest.ts";
import { fakeLibrarySync } from "./fake-library-sync.ts";
import { deleteServerDatabase } from "./fake-server.ts";
import { liveArxivPaper } from "./live-arxiv.ts";
import { deviceNarration } from "./narration-device.ts";
import { revenueCatPurchases } from "./purchases-revenuecat.ts";
import { stubPurchases } from "./purchases-stub.ts";
import { deviceVoices } from "./voices-device.ts";

/**
 * Every server concern, chosen in one place. Screens import `backend` and nothing else, so an
 * HTTP implementation replaces a fake here with no screen changes.
 */
export type Backend = {
    account: AccountService;
    library: LibrarySyncService;
    ingest: IngestService;
    narration: NarrationService;
    voices: VoicesService;
    purchases: PurchasesService;
    emailIn: EmailInService;
};

const revenueCatKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;

const purchases: PurchasesService = revenueCatKey
    ? revenueCatPurchases(revenueCatKey)
    : stubPurchases;

export const backend: Backend = {
    account: fakeAccount,
    library: fakeLibrarySync,
    ingest: createFakeIngest({
        // A server would know the plan from the store's notifications; the fake asks the store.
        planState: async () => effectiveState(await purchases.entitlement(), Date.now()),
        arxivPaper: liveArxivPaper,
    }),
    narration: deviceNarration,
    voices: deviceVoices,
    purchases,
    emailIn: fakeEmailIn,
};

/**
 * What the demo accounts need from the fakes: the code they accept and a way to wipe the fake
 * server. Null in release builds and once `account` is a real service, so the sign-in screen's
 * demo picker and development note go away with the fake.
 */
export const demoSignIn: { code: string; resetServer: () => Promise<void> } | null =
    __DEV__ && backend.account === fakeAccount
        ? { code: DEV_CODE, resetServer: deleteServerDatabase }
        : null;
