/** Folder names offered on the Folders tab before someone has made their own, in order. */
export const STARTER_FOLDERS = ["Reading group", "Thesis", "To read on the train", "Work"] as const;

/** From this many folders on, the tab shows no starters. */
export const STARTERS_UNTIL = 3;

/**
 * What the Folders tab offers: full rows while there are no folders, a single "also" line of the
 * starters left while there are one or two, and nothing after that.
 */
export type StarterOffer =
    { kind: "rows"; names: string[] } | { kind: "also"; names: string[] } | { kind: "none" };

function key(name: string): string {
    return name.trim().toLocaleLowerCase();
}

/** The starters to offer given the names of the folders that exist, skipping any already used. */
export function starterOffer(folderNames: readonly string[]): StarterOffer {
    if (folderNames.length >= STARTERS_UNTIL) return { kind: "none" };
    const taken = new Set(folderNames.map(key));
    const names = STARTER_FOLDERS.filter((name) => !taken.has(key(name)));
    if (folderNames.length === 0) return { kind: "rows", names };
    return names.length === 0 ? { kind: "none" } : { kind: "also", names };
}
