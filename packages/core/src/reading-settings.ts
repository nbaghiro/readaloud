import type { ReadingSettings } from "./library-sync.ts";
import { DEFAULT_SKIPS } from "./skip.ts";

/** A new account's settings, before onboarding sets voice, topics and skips. */
export const DEFAULT_SETTINGS: ReadingSettings = {
    font: "garamond",
    sizeDelta: 0,
    lineSpacing: "normal",
    highlight: "word",
    theme: "system",
    skip: DEFAULT_SKIPS,
    speed: 1,
    voiceId: "theo",
    topics: [],
    onboarded: false,
};

/** Fills in anything missing from stored settings, so an older record still reads. */
export function withDefaults(stored: Partial<ReadingSettings> | null): ReadingSettings {
    return {
        ...DEFAULT_SETTINGS,
        ...stored,
        skip: { ...DEFAULT_SKIPS, ...stored?.skip },
    };
}
