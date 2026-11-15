/**
 * The developer tools' "Simulate offline" and "Slow network". Every API call checks these, so the
 * offline and slow states of each screen can be tried in the simulator. Both are off unless
 * switched on in a development build.
 */

export type NetworkFlags = { offline: boolean; slow: boolean };

let flags: NetworkFlags = { offline: false, slow: false };
const listeners = new Set<() => void>();

export function networkFlags(): NetworkFlags {
    return flags;
}

export function setNetworkFlags(patch: Partial<NetworkFlags>): void {
    flags = { ...flags, ...patch };
    for (const listener of listeners) listener();
}

export function subscribeNetworkFlags(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
