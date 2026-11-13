import type { EmailInService } from "@readaloud/core/email-in";
import { notBuilt } from "./not-built.ts";

export const fakeEmailIn: EmailInService = {
    getAddress: notBuilt,
    rotate: notBuilt,
};
