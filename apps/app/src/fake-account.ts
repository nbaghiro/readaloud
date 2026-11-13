import type { AccountService } from "@readaloud/core/account";
import { notBuilt } from "./not-built.ts";

export const fakeAccount: AccountService = {
    requestCode: notBuilt,
    verifyCode: notBuilt,
    currentSession: async () => null,
    getAccount: notBuilt,
    updateAccount: notBuilt,
    signOut: notBuilt,
    deleteAccount: notBuilt,
};
