import { Hono } from "hono";
import { describe, expect, test } from "vitest";
import { fixedCode, perAddress, reviewAccounts } from "./accounts.ts";
import { productionProblems } from "./http.ts";
import { call, captureMail, newAccount, newEmail } from "./testing.ts";

const sent = captureMail();

function codeFor(email: string): string {
    const message = sent.findLast((m) => m.to === email);
    const code = message?.subject.match(/^(\d{6}) /)?.[1];
    if (!code) throw new Error(`No email for ${email}`);
    return code;
}

describe("signing in with an emailed code", () => {
    test("asks for a code, signs in with it and reads the account", async () => {
        const email = newEmail();
        const asked = await call("POST", "/v1/auth/code", {
            json: { email: ` ${email.toUpperCase()}` },
        });
        expect(asked.status).toBe(200);
        expect(asked.body.email).toBe(email);
        const verified = await call("POST", "/v1/auth/verify", {
            json: { email, code: codeFor(email) },
        });
        expect(verified.status).toBe(200);
        expect(verified.body.email).toBe(email);
        const token = String(verified.body.token);
        const me = await call("GET", "/v1/account", { token });
        expect(me.body).toMatchObject({ email, name: null, id: verified.body.accountId });
    });

    test("refuses a malformed email, a second code too soon and a wrong code", async () => {
        const bad = await call("POST", "/v1/auth/code", { json: { email: "not an email" } });
        expect(bad.body).toMatchObject({ code: "invalid" });
        const email = newEmail();
        await call("POST", "/v1/auth/code", { json: { email } });
        const again = await call("POST", "/v1/auth/code", { json: { email } });
        expect(again.status).toBe(429);
        expect(again.body.code).toBe("rate_limited");
        expect(Number(again.body.retryAfter)).toBeGreaterThan(0);
        const wrong = await call("POST", "/v1/auth/verify", { json: { email, code: "000000" } });
        expect(wrong.status).toBe(400);
        expect(wrong.body.message).toBe("That code isn't right. Check it and try again.");
    });

    test("spends a code after five wrong tries", async () => {
        const email = newEmail();
        await call("POST", "/v1/auth/code", { json: { email } });
        const right = codeFor(email);
        const wrongCode = right === "111111" ? "222222" : "111111";
        for (let i = 0; i < 5; i++) {
            await call("POST", "/v1/auth/verify", { json: { email, code: wrongCode } });
        }
        const late = await call("POST", "/v1/auth/verify", { json: { email, code: right } });
        expect(late.body.message).toBe(
            "That code has been tried too many times. Ask for a new one.",
        );
    });
});

describe("fixed codes for listed emails", () => {
    test("sign in with REVIEW_CODE, send no email and skip the resend wait", async () => {
        const email = newEmail();
        const env = {
            REVIEW_EMAILS: `other@example.org, ${email.toUpperCase()}`,
            REVIEW_CODE: "246810",
        };
        expect(reviewAccounts({ REVIEW_EMAILS: email })).toBe(null);
        expect(fixedCode(email, env)).toBe("246810");
        Object.assign(process.env, env);
        try {
            const before = sent.length;
            for (let i = 0; i < 3; i++) {
                const asked = await call("POST", "/v1/auth/code", { json: { email } });
                expect(asked.status).toBe(200);
            }
            expect(sent.length).toBe(before);
            const ok = await call("POST", "/v1/auth/verify", { json: { email, code: "246810" } });
            expect(ok.status).toBe(200);
        } finally {
            process.env.REVIEW_EMAILS = "";
            process.env.REVIEW_CODE = "";
        }
    });

    test("production refuses listed emails without a valid code", () => {
        expect(productionProblems({ REVIEW_EMAILS: "a@example.org" })).toContain("REVIEW_CODE");
    });
});

describe("the account", () => {
    test("renames, signs out and deletes", async () => {
        const { token } = await newAccount();
        const named = await call("PATCH", "/v1/account", { token, json: { name: "  Ada  " } });
        expect(named.body.name).toBe("Ada");
        const long = await call("PATCH", "/v1/account", { token, json: { name: "x".repeat(81) } });
        expect(long.status).toBe(400);
        const cleared = await call("PATCH", "/v1/account", { token, json: { name: "" } });
        expect(cleared.body.name).toBe(null);
        expect((await call("POST", "/v1/auth/sign-out", { token })).status).toBe(204);
        expect((await call("GET", "/v1/account", { token })).status).toBe(401);

        const other = await newAccount();
        expect((await call("DELETE", "/v1/account", { token: other.token })).status).toBe(204);
        const gone = await call("GET", "/v1/account", { token: other.token });
        expect(gone.body).toMatchObject({ code: "unauthorized" });
    });
});

describe("the per-address limits", () => {
    test("apply to this machine only in production", async () => {
        const counted = { taken: 0, take: () => (counted.taken += 1) };
        const app = new Hono();
        app.get("/", (c) => {
            perAddress(c, counted, false);
            perAddress(c, counted, true);
            return c.text("ok");
        });
        await app.request("/", { headers: { "x-forwarded-for": "::1" } });
        expect(counted.taken).toBe(1);
        await app.request("/", { headers: { "x-forwarded-for": "10.0.0.1" } });
        expect(counted.taken).toBe(3);
    });
});
