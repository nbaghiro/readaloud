import type { ReadingSettings } from "./library-sync.ts";
import { DEFAULT_SKIPS } from "./skip.ts";

/** A new account's settings, before onboarding sets the voice, speed, skipping and fields. */
export const DEFAULT_SETTINGS: ReadingSettings = {
    font: "garamond",
    sizeDelta: 0,
    lineSpacing: "normal",
    highlight: "word",
    theme: "system",
    skip: DEFAULT_SKIPS,
    speed: 1,
    voiceId: "theo",
    fields: [],
    onboarded: false,
};

/**
 * Fills in anything missing from stored settings, so an older record still reads. Records from
 * before fields carry `topics`, the material types onboarding used to ask about; they only set
 * skip defaults, which the record already holds, so they're dropped and fields start empty.
 */
export function withDefaults(
    stored: (Partial<ReadingSettings> & { topics?: unknown }) | null,
): ReadingSettings {
    const rest: Partial<ReadingSettings> & { topics?: unknown } = { ...stored };
    delete rest.topics;
    return {
        ...DEFAULT_SETTINGS,
        ...rest,
        skip: { ...DEFAULT_SKIPS, ...rest.skip },
    };
}
