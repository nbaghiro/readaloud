const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function hash(text: string): number {
    let value = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        value ^= text.charCodeAt(i);
        value = Math.imul(value, 0x01000193) >>> 0;
    }
    return value;
}

/**
 * The local part of a forwarding address: the first name, made safe for an address, a dot and
 * four characters derived from `seed` ("amara.k4p9"). The same seed always gives the same part;
 * rotating the address uses a new seed. Look-alike characters (0, o, 1, l, i) are left out.
 */
export function forwardingLocalPart(seed: string, name: string | null): string {
    const first = (name ?? "")
        .trim()
        .split(/\s+/)[0]
        ?.normalize("NFKD")
        .toLowerCase()
        .replace(/[^a-z]/g, "")
        .slice(0, 16);
    let value = hash(seed);
    let suffix = "";
    for (let i = 0; i < 4; i += 1) {
        suffix += ALPHABET[value % ALPHABET.length];
        value = Math.floor(value / ALPHABET.length) ^ hash(`${seed}:${i}`);
        value >>>= 0;
    }
    return `${first || "reader"}.${suffix}`;
}
