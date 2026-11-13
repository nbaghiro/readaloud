import type { AccountService } from "@readaloud/core/account";
import type { EmailInService } from "@readaloud/core/email-in";
import type { IngestService } from "@readaloud/core/ingest";
import type { LibrarySyncService } from "@readaloud/core/library-sync";
import type { NarrationService } from "@readaloud/core/narration";
import type { PurchasesService } from "@readaloud/core/purchases";
import type { VoicesService } from "@readaloud/core/voices";
import { fakeAccount } from "./fake-account.ts";
import { fakeEmailIn } from "./fake-email-in.ts";
import { fakeIngest } from "./fake-ingest.ts";
import { fakeLibrarySync } from "./fake-library-sync.ts";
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

export const backend: Backend = {
    account: fakeAccount,
    library: fakeLibrarySync,
    ingest: fakeIngest,
    narration: deviceNarration,
    voices: deviceVoices,
    purchases: revenueCatKey ? revenueCatPurchases(revenueCatKey) : stubPurchases,
    emailIn: fakeEmailIn,
};
