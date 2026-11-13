import { describe, expect, it } from "vitest";
import { ServiceError, isServiceError, toServiceError } from "./service-error.ts";

describe("ServiceError", () => {
    it("marks network and rate limits as retryable", () => {
        expect(new ServiceError("network", "Offline.").retryable).toBe(true);
        expect(new ServiceError("rate_limited", "Wait.", { retryAfter: 30 }).retryAfter).toBe(30);
        expect(new ServiceError("invalid", "Wrong code.").retryable).toBe(false);
    });

    it("recognises its own errors by code", () => {
        const error = new ServiceError("needs_server", "Not yet.");
        expect(isServiceError(error)).toBe(true);
        expect(isServiceError(error, "needs_server")).toBe(true);
        expect(isServiceError(error, "network")).toBe(false);
        expect(isServiceError(new Error("plain"))).toBe(false);
    });

    it("wraps unknown throws without losing a service error", () => {
        const error = new ServiceError("conflict", "Changed elsewhere.");
        expect(toServiceError(error)).toBe(error);
        expect(toServiceError(new TypeError("x")).code).toBe("unknown");
    });
});
