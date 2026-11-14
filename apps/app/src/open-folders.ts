import { Storage } from "expo-sqlite/kv-store";
import { useState } from "react";

/**
 * Which folders are open on the Folders tab, remembered per account on this phone. It's a view
 * preference, so it isn't synced. Before anything is stored, the first folder is open.
 */

function key(accountId: string): string {
    return `open-folders:${accountId}`;
}

function stored(accountId: string): string[] | null {
    try {
        const value = Storage.getItemSync(key(accountId));
        return value === null ? null : (JSON.parse(value) as string[]);
    } catch {
        return null;
    }
}

export function useOpenFolders(
    accountId: string | null,
    firstFolder: string | null,
): { open: readonly string[]; toggle: (id: string) => void } {
    const [state, setState] = useState<{ account: string | null; open: string[] | null }>(() => ({
        account: accountId,
        open: accountId === null ? null : stored(accountId),
    }));
    const current =
        state.account === accountId ? state.open : accountId === null ? null : stored(accountId);
    const open = current ?? (firstFolder === null ? [] : [firstFolder]);

    const toggle = (id: string) => {
        const next = open.includes(id) ? open.filter((x) => x !== id) : [...open, id];
        setState({ account: accountId, open: next });
        if (accountId === null) return;
        try {
            Storage.setItemSync(key(accountId), JSON.stringify(next));
        } catch {
            // A view preference; losing it is harmless.
        }
    };
    return { open, toggle };
}
