import type { EmailInAddress, EmailInService } from "@readaloud/core/email-in";
import { request } from "./api.ts";

/** The forwarding address through the API. Nothing receives mail yet; `receiving` says so. */
export const httpEmailIn: EmailInService = {
    getAddress: () => request<EmailInAddress>("GET", "/v1/email-in"),
    rotate: () => request<EmailInAddress>("POST", "/v1/email-in/rotate"),
};
