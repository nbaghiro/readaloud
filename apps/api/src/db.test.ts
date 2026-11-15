import { describe, expect, test } from "vitest";
import { connectionUrl } from "./db.ts";

describe("connectionUrl", () => {
    test("drops Neon's channel_binding and keeps sslmode", () => {
        const neon =
            "postgresql://user:secret@ep-name.us-east-2.aws.neon.tech/readaloud?sslmode=require&channel_binding=require";
        const url = new URL(connectionUrl(neon));
        expect(url.searchParams.get("sslmode")).toBe("require");
        expect(url.searchParams.has("channel_binding")).toBe(false);
        expect(url.host).toBe("ep-name.us-east-2.aws.neon.tech");
    });

    test("leaves other URLs alone", () => {
        const local = "postgres://readaloud:readaloud@localhost:8151/readaloud";
        expect(connectionUrl(local)).toBe(local);
    });
});
