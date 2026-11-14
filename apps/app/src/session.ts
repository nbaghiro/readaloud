import type { CodeRequest } from "@readaloud/core/account";
import { normalizeEmail } from "@readaloud/core/sign-in-code";
import { toServiceError, type ServiceError } from "@readaloud/core/service-error";
import { useSyncExternalStore } from "react";
import { backend, demoSignIn } from "./backend.ts";
import { deleteDatabase, openDatabase } from "./database.ts";
import { demoAccountFor, demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { deleteAllDocumentFiles, deleteDocumentFiles } from "./document-files.ts";
import { clearAccount, pendingRecords, resetLibraryCache, setLibraryAccount } from "./library.ts";
import { closePlayback } from "./playback.ts";
import { pullAll, pushNow, startSync, stopSync } from "./sync.ts";

/**
 * Who's signed in. Sign-in keeps the session, links purchases to the account and pulls the whole
 * library before Home shows. Signing out clears this account's data from the phone; the service
 * keeps it, so signing in again brings it back.
 */

export type SessionState =
    | { status: "loading" }
    | { status: "signedOut"; error: ServiceError | null }
    | { status: "signedIn"; accountId: string; email: string };

let state: SessionState = { status: "loading" };
const listeners = new Set<() => void>();

function setState(next: SessionState): void {
    state = next;
    for (const listener of listeners) listener();
}

export function sessionState(): SessionState {
    return state;
}

export function useSession(): SessionState {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => state,
    );
}

function signedOutElsewhere(): void {
    finishSignOut().catch(() => undefined);
}

async function enter(accountId: string, email: string, pullFirst: boolean): Promise<void> {
    setLibraryAccount(accountId);
    // Purchases can be linked later if the store doesn't answer now.
    await backend.purchases.identify(accountId).catch(() => undefined);
    if (pullFirst) {
        await pullAll(accountId);
    } else {
        pullAll(accountId).catch(() => undefined);
    }
    startSync(accountId, signedOutElsewhere);
    setState({ status: "signedIn", accountId, email });
}

let restoring: Promise<void> | null = null;

/** Opens the database and picks up the kept session. Runs once, before the first screen. */
export function restoreSession(): Promise<void> {
    restoring ??= (async () => {
        try {
            await openDatabase();
            const session = await backend.account.currentSession();
            if (session === null) {
                setState({ status: "signedOut", error: null });
                return;
            }
            await enter(session.accountId, session.email, false);
        } catch (error) {
            setState({ status: "signedOut", error: toServiceError(error) });
        }
    })();
    return restoring;
}

export function requestCode(email: string): Promise<CodeRequest> {
    return backend.account.requestCode(email);
}

/** Exchanges the code for a session and loads the library. Rejects with a `ServiceError`. */
export async function signIn(email: string, code: string): Promise<void> {
    const session = await backend.account.verifyCode(normalizeEmail(email), code);
    try {
        await enter(session.accountId, session.email, true);
    } catch (error) {
        // Without the library there's nothing to show; sign out so the person can try again.
        await backend.account.signOut().catch(() => undefined);
        setLibraryAccount(null);
        stopSync();
        throw toServiceError(error);
    }
}

async function finishSignOut(): Promise<void> {
    const current = state;
    closePlayback();
    stopSync();
    await backend.account.signOut().catch(() => undefined);
    await backend.purchases.identify(null).catch(() => undefined);
    setLibraryAccount(null);
    if (current.status === "signedIn") {
        clearAccount(current.accountId);
        deleteDocumentFiles(current.accountId);
    }
    setState({ status: "signedOut", error: null });
}

/**
 * Sends any unsent edits, then signs out and clears this account from the phone. When some edits
 * can't be sent, nothing is cleared and it resolves "unsent", unless `discard` is set.
 */
export async function signOut(
    options: { discard?: boolean } = {},
): Promise<"signedOut" | "unsent"> {
    if (state.status === "signedIn") {
        const accountId = state.accountId;
        await pushNow(accountId).catch(() => undefined);
        if (options.discard !== true && pendingRecords(accountId).length > 0) return "unsent";
    }
    await finishSignOut();
    return "signedOut";
}

/** Deletes the account on the service, then everything kept for it here. */
export async function deleteAccount(): Promise<void> {
    await backend.account.deleteAccount();
    await finishSignOut();
}

/** The demo account behind the current session, in development builds. */
export function currentDemoAccount(): DemoAccount | null {
    return state.status === "signedIn" ? demoAccountFor(state.email) : null;
}

/** Signs in to a demo account with the development code. Development builds only. */
export async function signInAsDemo(key: DemoAccount["key"]): Promise<void> {
    const account = demoFixtures?.accounts.find((candidate) => candidate.key === key);
    if (demoSignIn === null || account === undefined) return;
    if (state.status === "signedIn") {
        if (state.email === account.email) return;
        await signOut({ discard: true });
    }
    await signIn(account.email, demoSignIn.code);
}

/**
 * Deletes both databases and every saved body, then signs in again as the same demo account,
 * which seeds it fresh from the fixtures. Development builds only.
 */
export async function resetToFixtures(): Promise<void> {
    if (demoSignIn === null) return;
    const demoServer = demoSignIn;
    const demo = currentDemoAccount();
    closePlayback();
    stopSync();
    await backend.purchases.identify(null).catch(() => undefined);
    setLibraryAccount(null);
    setState({ status: "loading" });
    await deleteDatabase();
    await demoServer.resetServer();
    deleteAllDocumentFiles();
    resetLibraryCache();
    await openDatabase();
    setState({ status: "signedOut", error: null });
    if (demo !== null) await signIn(demo.email, demoServer.code);
}
