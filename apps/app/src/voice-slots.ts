import type { SystemVoice } from "../modules/narrate/narrate.ts";

/**
 * The six voices the voice sheet offers, with the design's names. Each resolves to the best
 * installed English system voice for its locale; which voices finally ship is still open.
 */
export type VoiceSlot = {
    id: string;
    name: string;
    locale: string;
    gender: "male" | "female";
};

export const VOICE_SLOTS: readonly VoiceSlot[] = [
    { id: "theo", name: "Theo", locale: "en-GB", gender: "male" },
    { id: "maren", name: "Maren", locale: "en-US", gender: "female" },
    { id: "priya", name: "Priya", locale: "en-IN", gender: "female" },
    // iOS has no Ghanaian English voice, so the design's en-GH slot uses South African English.
    { id: "kofi", name: "Kofi", locale: "en-ZA", gender: "male" },
    { id: "ada", name: "Ada", locale: "en-US", gender: "female" },
    { id: "lin", name: "Lin", locale: "en-AU", gender: "female" },
];

const ACCENTS: Record<string, string> = {
    "en-GB": "British English",
    "en-US": "US English",
    "en-IN": "Indian English",
    "en-ZA": "South African English",
    "en-AU": "Australian English",
    "en-IE": "Irish English",
    "en-NZ": "New Zealand English",
    "en-CA": "Canadian English",
    "en-SG": "Singapore English",
    "en-GB-u-sd-gbsct": "Scottish English",
};

export function accentName(locale: string): string {
    return ACCENTS[locale] ?? "English";
}

const QUALITY = { premium: 2, enhanced: 1, default: 0 } as const;

function best(voices: readonly SystemVoice[]): SystemVoice | null {
    return [...voices].sort((a, b) => QUALITY[b.quality] - QUALITY[a.quality])[0] ?? null;
}

/**
 * Each slot's system voice: the same locale and gender first (best quality), then the same locale,
 * then another English locale no earlier slot uses. No voice is given to two slots.
 */
export function resolveSlots(
    voices: readonly SystemVoice[],
): { slot: VoiceSlot; voice: SystemVoice | null }[] {
    const used = new Set<string>();
    const usedLocales = new Set<string>();
    return VOICE_SLOTS.map((slot) => {
        const free = voices.filter((voice) => !used.has(voice.identifier));
        const voice =
            best(
                free.filter(
                    (voice) => voice.language === slot.locale && voice.gender === slot.gender,
                ),
            ) ??
            best(free.filter((voice) => voice.language === slot.locale)) ??
            best(free.filter((voice) => !usedLocales.has(voice.language)));
        if (voice !== null) {
            used.add(voice.identifier);
            usedLocales.add(voice.language);
        }
        return { slot, voice };
    });
}
