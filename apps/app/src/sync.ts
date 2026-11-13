import { isServiceError, type ServiceError, toServiceError } from "@readaloud/core/service-error";
import { AppState } from "react-native";
import { useSyncExternalStore } from "react";
import { backend } from "./backend.ts";
import {
    applyRecords,
    markPushed,
    onLocalChange,
    pendingRecords,
    saveSyncState,
    syncCursor,
} from "./library.ts";

/**
 * Keeps the local library in step with the library service: a full pull after sign-in, a pull on
 * returning to the foreground and every five minutes, and a push two seconds after the last edit
 * and on going to the background.
 */

const PULL_EVERY_MS = 5 * 60_000;
const PUSH_AFTER_MS = 2000;

export type SyncStatus = { busy: boolean; error: ServiceError | null; lastPullAt: number | null };

let status: SyncStatus = { busy: false, error: null, lastPullAt: null };
const listeners = new Set<() => void>();

function setStatus(patch: Partial<SyncStatus>): void {
    status = { ...status, ...patch };
    for (const listener of listeners) listener();
}

export function useSyncStatus(): SyncStatus {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => status,
    );
}

/** Pulls every page of changes since the last pull. */
export async function pullAll(accountId: string): Promise<void> {
    setStatus({ busy: true });
    try {
        let cursor = syncCursor(accountId);
        for (;;) {
            const page = await backend.library.pull(cursor);
            applyRecords(accountId, page.records);
            cursor = page.cursor;
            saveSyncState(accountId, { cursor });
            if (!page.more) break;
        }
        const now = Date.now();
        saveSyncState(accountId, { pulledAt: now });
        setStatus({ busy: false, error: null, lastPullAt: now });
    } catch (error) {
        setStatus({ busy: false, error: toServiceError(error) });
        throw toServiceError(error);
    }
}

/** Pushes local edits. Rejected records are replaced by the next pull. */
export async function pushNow(accountId: string): Promise<void> {
    const records = pendingRecords(accountId);
    if (records.length === 0) return;
    const { rejected } = await backend.library.push(records);
    const kept = new Set(rejected);
    markPushed(
        accountId,
        records.filter((record) => !kept.has(record.id)),
    );
    saveSyncState(accountId, { pushedAt: Date.now() });
    if (rejected.length > 0) await pullAll(accountId);
}

let stop: (() => void) | null = null;

/**
 * Starts the background schedule for a signed-in account. `onSignedOut` runs when the service
 * says the session has ended.
 */
export function startSync(accountId: string, onSignedOut: () => void): void {
    stopSync();
    let pushTimer: ReturnType<typeof setTimeout> | null = null;
    const failed = (error: unknown) => {
        const serviceError = toServiceError(error);
        setStatus({ error: serviceError });
        if (isServiceError(serviceError, "unauthorized")) onSignedOut();
    };
    const pull = () => {
        pullAll(accountId).catch(failed);
    };
    const push = () => {
        if (pushTimer !== null) clearTimeout(pushTimer);
        pushTimer = null;
        pushNow(accountId).catch(failed);
    };
    const offChange = onLocalChange(() => {
        if (pushTimer !== null) clearTimeout(pushTimer);
        pushTimer = setTimeout(push, PUSH_AFTER_MS);
    });
    const appState = AppState.addEventListener("change", (state) => {
        if (state === "active") pull();
        if (state === "background") push();
    });
    const interval = setInterval(pull, PULL_EVERY_MS);
    stop = () => {
        offChange();
        appState.remove();
        clearInterval(interval);
        if (pushTimer !== null) clearTimeout(pushTimer);
    };
}

export function stopSync(): void {
    stop?.();
    stop = null;
    setStatus({ busy: false, error: null });
}
