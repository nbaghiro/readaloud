import { toServiceError } from "@readaloud/core/service-error";
import type { Suggestion } from "@readaloud/core/suggestions";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { backend } from "./backend.ts";
import { useLibraryItems } from "./library.ts";
import { useSession } from "./session.ts";
import { useSyncStatus } from "./sync.ts";

/**
 * The account's suggestions, shared by Home and the Suggestions screen. They aren't stored on the
 * phone: the list is asked for again when either screen comes into view, when the library changes
 * and when new settings reach the server. The last list is kept in memory meanwhile, so a
 * dismissed or added paper leaves at once and the list doesn't flicker.
 */

export const SUGGESTIONS_LIMIT = 20;

export type SuggestionFeed = {
    status: "loading" | "ready" | "error";
    suggestions: Suggestion[];
    message: string | null;
};

type Store = SuggestionFeed & { account: string | null; inFlight: boolean };

const EMPTY: Store = {
    account: null,
    status: "loading",
    suggestions: [],
    message: null,
    inFlight: false,
};
let store: Store = EMPTY;
const listeners = new Set<() => void>();

function set(next: Store): void {
    store = next;
    for (const listener of listeners) listener();
}

async function refresh(account: string): Promise<void> {
    if (store.account !== account) set({ ...EMPTY, account });
    if (store.inFlight) return;
    set({ ...store, inFlight: true });
    try {
        const suggestions = await backend.suggestions.list(SUGGESTIONS_LIMIT);
        if (store.account !== account) return;
        set({ account, status: "ready", suggestions, message: null, inFlight: false });
    } catch (error) {
        if (store.account !== account) return;
        // A list already shown stays; the error only shows when there's nothing to show.
        set({
            ...store,
            status: store.suggestions.length > 0 ? "ready" : "error",
            message: toServiceError(error).message,
            inFlight: false,
        });
    }
}

/** Tells the server a suggestion was added. Best effort: the paper is in the library either way. */
export function noteAdded(id: string): void {
    backend.suggestions.added(id).catch(() => undefined);
}

export function useSuggestions(): SuggestionFeed & {
    retry: () => void;
    dismiss: (id: string) => Promise<string | null>;
} {
    const session = useSession();
    const account = session.status === "signedIn" ? session.accountId : null;
    const items = useLibraryItems();
    const { lastPullAt, settingsPushedAt } = useSyncStatus();
    const libraryKey = useMemo(
        () =>
            items
                .map((item) => item.arxivId ?? item.id)
                .sort()
                .join(","),
        [items],
    );
    const current = useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => store,
    );

    const load = useCallback(() => {
        if (account !== null) {
            refresh(account).catch(() => undefined);
        }
    }, [account]);

    useFocusEffect(load);
    useEffect(load, [load, libraryKey, lastPullAt, settingsPushedAt]);

    const dismiss = async (id: string): Promise<string | null> => {
        const before = store.suggestions;
        set({ ...store, suggestions: before.filter((s) => s.id !== id) });
        try {
            await backend.suggestions.dismiss(id);
            return null;
        } catch (error) {
            set({ ...store, suggestions: before });
            return toServiceError(error).message;
        }
    };

    const feed =
        current.account === account
            ? current
            : { status: "loading" as const, suggestions: [], message: null };
    return {
        status: feed.status,
        suggestions: feed.suggestions,
        message: feed.message,
        retry: load,
        dismiss,
    };
}
