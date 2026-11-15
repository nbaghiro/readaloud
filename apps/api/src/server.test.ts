import { describe, expect, test } from "vitest";
import { call } from "./testing.ts";

describe("server", () => {
    test("/health answers without the database, /health/deep checks it and storage", async () => {
        const light = await call("GET", "/health");
        expect(light.status).toBe(200);
        expect(light.body).toEqual({ ok: true });
        const deep = await call("GET", "/health/deep");
        expect(deep.status).toBe(200);
        expect(deep.body).toEqual({ ok: true, database: true, storage: true });
    });

    test("unknown routes answer in the error shape", async () => {
        const res = await call("GET", "/v1/nothing-here");
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ code: "not_found", message: "Not found." });
    });

    test("every account route refuses a caller with no session", async () => {
        const id = "00000000-0000-4000-8000-000000000000";
        const routes: [string, string][] = [
            ["GET", "/v1/account"],
            ["PATCH", "/v1/account"],
            ["DELETE", "/v1/account"],
            ["GET", "/v1/library/changes"],
            ["POST", "/v1/library/changes"],
            ["POST", "/v1/documents"],
            ["GET", `/v1/documents/${id}`],
            ["GET", "/v1/entitlement"],
            ["POST", "/v1/entitlement/dev-purchase"],
            ["GET", "/v1/email-in"],
            ["POST", "/v1/email-in/rotate"],
        ];
        for (const [method, path] of routes) {
            const res = await call(method, path, { json: {} });
            expect(res.status, `${method} ${path}`).toBe(401);
        }
    });
});
