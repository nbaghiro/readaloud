import type { AccountService } from "@readaloud/core/account";
import type { EmailInService } from "@readaloud/core/email-in";
import type { IngestService } from "@readaloud/core/ingest";
import type { LibrarySyncService } from "@readaloud/core/library-sync";
import type { NarrationService } from "@readaloud/core/narration";
import { effectiveState } from "@readaloud/core/plan";
import type { PurchasesService } from "@readaloud/core/purchases";
import type { SuggestionService } from "@readaloud/core/suggestions";
import type { VoicesService } from "@readaloud/core/voices";
import { createDeviceIngest } from "./device-ingest.ts";
import { httpAccount } from "./http-account.ts";
import { httpEmailIn } from "./http-email-in.ts";
import { addDocument, httpLibrarySync } from "./http-library-sync.ts";
import { httpSuggestions } from "./http-suggestions.ts";
import { libraryItems, storedJob } from "./library.ts";
import { liveArxivPaper } from "./live-arxiv.ts";
import { deviceNarration } from "./narration-device.ts";
import { revenueCatPurchases } from "./purchases-revenuecat.ts";
import { stubPurchases } from "./purchases-stub.ts";
import { deviceVoices } from "./voices-device.ts";

/**
 * Every server concern, chosen in one place. Screens import `backend` and nothing else. Account,
 * library sync, email-in and suggestions go to the API (`src/api.ts`); ingest, narration and
 * voices run on the phone; purchases go through RevenueCat when it has a key.
 */
export type Backend = {
    account: AccountService;
    library: LibrarySyncService;
    ingest: IngestService;
    narration: NarrationService;
    voices: VoicesService;
    purchases: PurchasesService;
    emailIn: EmailInService;
    suggestions: SuggestionService;
};

const revenueCatKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;

const purchases: PurchasesService = revenueCatKey
    ? revenueCatPurchases(revenueCatKey)
    : stubPurchases;

export const backend: Backend = {
    account: httpAccount,
    library: httpLibrarySync,
    ingest: createDeviceIngest({
        planState: async () => effectiveState(await purchases.entitlement(), Date.now()),
        arxivPaper: liveArxivPaper,
        libraryItems,
        addDocument,
        storedJob,
    }),
    narration: deviceNarration,
    voices: deviceVoices,
    purchases,
    emailIn: httpEmailIn,
    suggestions: httpSuggestions,
};
