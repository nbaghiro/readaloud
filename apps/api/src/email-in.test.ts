import { describe, expect, test } from "vitest";
import { call, newAccount } from "./testing.ts";

describe("email-in", () => {
    test("gives an address that doesn't receive yet, and a new one on rotate", async () => {
        const { token, email } = await newAccount();
        const first = await call("GET", "/v1/email-in", { token });
        expect(first.body).toMatchObject({ allowedSenders: [email], receiving: false });
        expect(String(first.body.address)).toMatch(/^reader\.[a-z0-9]{4}@inbox\.readaloud\.live$/);
        const rotated = await call("POST", "/v1/email-in/rotate", { token });
        expect(rotated.body.address).not.toBe(first.body.address);
    });
});
