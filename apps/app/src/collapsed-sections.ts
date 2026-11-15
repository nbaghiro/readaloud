import { Storage } from "expo-sqlite/kv-store";
import { useState } from "react";

/**
 * Which of Home's sections are collapsed, remembered per account on this phone. Like the open
 * folders, it's a view preference, so it isn't synced. Every section starts open.
 */

export type HomeSection = "continue" | "suggestions";

function key(accountId: string): string {
    return `collapsed-sections:${accountId}`;
}

function stored(accountId: string): HomeSection[] {
    try {
        const value = Storage.getItemSync(key(accountId));
        return value === null ? [] : (JSON.parse(value) as HomeSection[]);
    } catch {
        return [];
    }
}

export function useCollapsedSections(accountId: string | null): {
    collapsed: (section: HomeSection) => boolean;
    toggle: (section: HomeSection) => void;
} {
    const [state, setState] = useState<{ account: string | null; collapsed: HomeSection[] }>(
        () => ({
            account: accountId,
            collapsed: accountId === null ? [] : stored(accountId),
        }),
    );
    const current =
        state.account === accountId ? state.collapsed : accountId === null ? [] : stored(accountId);

    const toggle = (section: HomeSection) => {
        const next = current.includes(section)
            ? current.filter((x) => x !== section)
            : [...current, section];
        setState({ account: accountId, collapsed: next });
        if (accountId === null) return;
        try {
            Storage.setItemSync(key(accountId), JSON.stringify(next));
        } catch {
            // A view preference; losing it is harmless.
        }
    };
    return { collapsed: (section) => current.includes(section), toggle };
}
