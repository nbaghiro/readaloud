import { getRandomBytes, getRandomValues } from "expo-crypto";
import { monotonicFactory } from "ulid";

// Hermes has no crypto.getRandomValues, so ULIDs draw their randomness from expo-crypto.
const ulid = monotonicFactory(() => {
    const bytes = getRandomValues(new Uint32Array(1));
    return (bytes[0] ?? 0) / 0x1_0000_0000;
});

/** A new ULID: sortable by creation time, made on the phone. */
export function newId(): string {
    return ulid();
}

/** An opaque random token, 32 bytes as hex. */
export function newToken(): string {
    return Array.from(getRandomBytes(32), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Six random digits for a sign-in code. */
export function newCode(): string {
    const value = getRandomValues(new Uint32Array(1))[0] ?? 0;
    return String(value % 1_000_000).padStart(6, "0");
}
