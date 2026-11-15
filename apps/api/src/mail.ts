import nodemailer from "nodemailer";
import { isProduction, log } from "./http.ts";

/**
 * Sends email. With SMTP_URL set it goes through that server; without it, outside production, the
 * message is written to the API log instead, so a local sign-in code can be read there.
 */

const mailFrom = process.env.MAIL_FROM ?? "Readaloud <hello@readaloud.live>";
const smtpUrl = process.env.SMTP_URL ?? "";
const transport = smtpUrl ? nodemailer.createTransport(smtpUrl) : null;

export type Message = { to: string; subject: string; text: string };

/** Replaceable so tests can see what would be sent. */
export const mail = {
    async send(message: Message): Promise<void> {
        if (transport !== null) {
            await transport.sendMail({ from: mailFrom, ...message });
            return;
        }
        if (isProduction) throw new Error("SMTP_URL isn't set");
        log("info", "email (development transport)", {
            to: message.to,
            subject: message.subject,
            text: message.text,
        });
    },
};
