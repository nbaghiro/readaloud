import { getRandomValues } from "expo-crypto";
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
