import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { db, waitlist } from "./db.ts";
import { app, call, newAddress, newEmail } from "./testing.ts";
import { corsOrigins } from "./waitlist.ts";

async function rowFor(email: string) {
    const [row] = await db.select().from(waitlist).where(eq(waitlist.email, email));
    return row ?? null;
}

describe("waitlist", () => {
    test("stores the address, platform and source", async () => {
        const email = newEmail();
        const res = await call("POST", "/v1/waitlist", {
            json: { email: ` ${email.toUpperCase()} `, platform: "android", source: "/get/" },
        });
        expect(res.status).toBe(200);
        expect(res.body.joined).toBe(true);
        const row = await rowFor(email);
        expect(row?.platform).toBe("android");
        expect(row?.source).toBe("/get/");
    });

    test("takes a null platform and a missing source", async () => {
        const email = newEmail();
        const res = await call("POST", "/v1/waitlist", { json: { email, platform: null } });
        expect(res.status).toBe(200);
        const row = await rowFor(email);
        expect(row?.platform).toBeNull();
        expect(row?.source).toBe("/get/");
    });

    test("joining again succeeds and keeps the first sign-up", async () => {
        const email = newEmail();
        await call("POST", "/v1/waitlist", { json: { email, platform: "ios" } });
        const again = await call("POST", "/v1/waitlist", { json: { email, platform: "android" } });
        expect(again.status).toBe(200);
        expect((await rowFor(email))?.platform).toBe("ios");
    });

    test("refuses an invalid address, platform or source", async () => {
        const bad = [
            { email: "not an email" },
            { email: newEmail(), platform: "windows" },
            { email: newEmail(), source: "<script>" },
            { platform: "ios" },
        ];
        for (const json of bad) {
            const res = await call("POST", "/v1/waitlist", { json });
            expect(res.status, JSON.stringify(json)).toBe(400);
            expect(res.body.code).toBe("invalid");
        }
    });

    test("limits sign-ups per address", async () => {
        const headers = { "x-forwarded-for": newAddress() };
        for (let i = 0; i < 10; i++) {
            const res = await call("POST", "/v1/waitlist", {
                headers,
                json: { email: newEmail() },
            });
            expect(res.status).toBe(200);
        }
        const res = await call("POST", "/v1/waitlist", { headers, json: { email: newEmail() } });
        expect(res.status).toBe(429);
    });

    test("answers the site's preflight and no other origin's", async () => {
        const preflight = (origin: string) =>
            app.request("/v1/waitlist", {
                method: "OPTIONS",
                headers: {
                    origin,
                    "access-control-request-method": "POST",
                    "access-control-request-headers": "content-type",
                },
            });
        for (const origin of ["https://readaloud.live", "https://www.readaloud.live"]) {
            const res = await preflight(origin);
            expect(res.status).toBe(204);
            expect(res.headers.get("access-control-allow-origin")).toBe(origin);
            expect(res.headers.get("access-control-allow-methods")).toContain("POST");
            expect(res.headers.get("access-control-allow-headers")?.toLowerCase()).toContain(
                "content-type",
            );
        }
        const other = await preflight("https://example.com");
        expect(other.headers.get("access-control-allow-origin")).toBeNull();
    });

    test("CORS_ORIGINS replaces the default origins", () => {
        expect(corsOrigins({})).toEqual(["https://readaloud.live", "https://www.readaloud.live"]);
        expect(corsOrigins({ CORS_ORIGINS: " http://127.0.0.1:8159 ," })).toEqual([
            "http://127.0.0.1:8159",
        ]);
    });
});
