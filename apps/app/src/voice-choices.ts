import type { Voice } from "@readaloud/core/voices";
import { useEffect, useState } from "react";
import { Narrate } from "../modules/narrate/narrate.ts";
import { backend } from "./backend.ts";
import { accentName, VOICE_SLOTS } from "./voice-slots.ts";

/**
 * The voice slots as onboarding and Settings show them. Each shows the accent of the voice that
 * plays; until the voices service answers, the slot's preferred accent stands in.
 */

const SLOTS: readonly Voice[] = VOICE_SLOTS.map((slot) => ({
    id: slot.id,
    name: slot.name,
    locale: slot.locale,
    accent: accentName(slot.locale),
    available: true,
    quality: "default",
    engineVoiceId: null,
}));

export function useVoiceChoices(): readonly Voice[] {
    const [voices, setVoices] = useState<readonly Voice[]>(SLOTS);
    useEffect(() => {
        let live = true;
        backend.voices.list().then(
            (list) => {
                if (live && list.length > 0) setVoices(list);
            },
            () => undefined,
        );
        return () => {
            live = false;
        };
    }, []);
    return voices;
}

export function voiceNamed(voices: readonly Voice[], id: string): Voice {
    return voices.find((voice) => voice.id === id) ?? SLOTS[0]!;
}

/** Renders the slot's sample sentence and plays it. Rejects with a `ServiceError`. */
export async function playVoiceSample(voiceId: string): Promise<void> {
    const sample = await backend.voices.sample(voiceId);
    await Narrate.playSample(sample.audioFile);
}
