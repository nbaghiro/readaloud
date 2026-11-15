import { isServiceError, type ServiceError, toServiceError } from "@readaloud/core/service-error";
import type { IngestJob } from "@readaloud/core/ingest";
import { recordKey } from "@readaloud/core/sync-merge";
import { AppState } from "react-native";
import { useSyncExternalStore } from "react";
import { backend } from "./backend.ts";
import {
    applyRecords,
    markPushed,
    onLocalChange,
    pendingRecords,
    rememberJob,
    removeUnseen,
    saveSyncState,
    unfinishedJobs,
    syncCursor,
} from "./library.ts";

/**
 * Keeps the local library in step with the library service: a full pull after sign-in, a pull on
 * returning to the foreground and every five minutes, and a push two seconds after the last edit
 * and on going to the background.
 */

const PULL_EVERY_MS = 5 * 60_000;
const PUSH_AFTER_MS = 2000;

export type SyncStatus = {
    busy: boolean;
    error: ServiceError | null;
    lastPullAt: number | null;
    /** When settings last reached the server, so suggestions can follow new onboarding topics. */
    settingsPushedAt: number | null;
};

let status: SyncStatus = { busy: false, error: null, lastPullAt: null, settingsPushedAt: null };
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

/** Pulls every page from `cursor`, and returns the keys of the records it brought. */
async function pullFrom(accountId: string, from: string | null): Promise<Set<string>> {
    const seen = new Set<string>();
    let cursor = from;
    for (;;) {
        const page = await backend.library.pull(cursor);
        applyRecords(accountId, page.records);
        for (const record of page.records) seen.add(recordKey(record));
        cursor = page.cursor;
        saveSyncState(accountId, { cursor });
        if (!page.more) return seen;
    }
}

/** Pulls every page of changes since the last pull. */
export async function pullAll(accountId: string): Promise<void> {
    setStatus({ busy: true });
    try {
        try {
            await pullFrom(accountId, syncCursor(accountId));
        } catch (error) {
            if (!isServiceError(error, "conflict")) throw error;
            // The service can't carry on from the saved cursor: pull everything and drop what it
            // no longer has, keeping edits that haven't been pushed.
            removeUnseen(accountId, await pullFrom(accountId, null));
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
    const kept = new Set(rejected.map(recordKey));
    markPushed(
        accountId,
        records.filter((record) => !kept.has(recordKey(record))),
    );
    saveSyncState(accountId, { pushedAt: Date.now() });
    if (records.some((record) => record.kind === "settings" && !kept.has(recordKey(record)))) {
        setStatus({ settingsPushedAt: Date.now() });
    }
    if (rejected.length > 0) await pullAll(accountId);
}

let stop: (() => void) | null = null;
const tracked = new Map<string, () => void>();

/**
 * Follows an ingest job until it ends: mirrors each change into the local `ingest_jobs` table
 * (which `useJob` and `useJobs` read) and pulls when it's done, so the new paper is in the
 * library by the time the Processing screen shows "Choose what to hear".
 */
export function trackJob(job: IngestJob): void {
    rememberJob(job);
    if (tracked.has(job.id)) return;
    const unsubscribe = backend.ingest.watch(job.id, (next) => {
        if (next.state === "done") {
            syncNow().then(
                () => rememberJob(next),
                () => rememberJob(next),
            );
        } else {
            rememberJob(next);
        }
        if (next.state !== "queued" && next.state !== "running") {
            tracked.get(job.id)?.();
            tracked.delete(job.id);
        }
    });
    tracked.set(job.id, unsubscribe);
}

/**
 * Brings the local job list in step with the service: follows jobs that are still running and
 * records how the others ended, including ones that ended while the app wasn't running.
 */
export async function reconcileJobs(): Promise<void> {
    const local = unfinishedJobs();
    const waiting = new Set(local.map((job) => job.id));
    const jobs = await backend.ingest.list();
    const listed = new Set(jobs.map((job) => job.id));
    let finished = false;
    for (const job of jobs) {
        if (job.state === "queued" || job.state === "running") {
            trackJob(job);
        } else if (waiting.has(job.id)) {
            finished ||= job.state === "done";
            rememberJob(job);
        }
    }
    for (const stale of local) {
        if (listed.has(stale.id)) continue;
        try {
            const job = await backend.ingest.get(stale.id);
            if (job.state === "queued" || job.state === "running") {
                trackJob(job);
            } else {
                finished ||= job.state === "done";
                rememberJob(job);
            }
        } catch (error) {
            if (!isServiceError(error, "not_found")) throw error;
            rememberJob({
                ...stale,
                state: "failed",
                error: { code: "not_found", message: JOB_LOST },
                updatedAt: Date.now(),
            });
        }
    }
    if (finished) await syncNow();
}

const JOB_LOST = "This paper couldn't be added. Try adding it again.";

let syncing: string | null = null;

/**
 * Pulls now, for when the app knows something changed on the service: an ingest job finished,
 * or the person pulled to refresh. Resolves when the library is up to date.
 */
export async function syncNow(): Promise<void> {
    if (syncing === null) return;
    const accountId = syncing;
    await pushNow(accountId);
    await pullAll(accountId);
}

/**
 * Starts the background schedule for a signed-in account. `onSignedOut` runs when the service
 * says the session has ended.
 */
export function startSync(accountId: string, onSignedOut: () => void): void {
    stopSync();
    syncing = accountId;
    let pushTimer: ReturnType<typeof setTimeout> | null = null;
    const failed = (error: unknown) => {
        const serviceError = toServiceError(error);
        setStatus({ error: serviceError });
        if (isServiceError(serviceError, "unauthorized")) onSignedOut();
    };
    const pull = () => {
        pullAll(accountId).catch(failed);
        reconcileJobs().catch(failed);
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
    reconcileJobs().catch(failed);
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
    syncing = null;
    for (const unsubscribe of tracked.values()) unsubscribe();
    tracked.clear();
    setStatus({ busy: false, error: null });
}
