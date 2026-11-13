import type { LibrarySyncService } from "@readaloud/core/library-sync";
import { notBuilt } from "./not-built.ts";

export const fakeLibrarySync: LibrarySyncService = {
    pull: notBuilt,
    push: notBuilt,
    getDocument: notBuilt,
};
