import type { Voice } from "@readaloud/core/voices";
import { useEffect, useState } from "react";
import { Narrate } from "../modules/narrate/narrate.ts";
import { backend } from "./backend.ts";

/**
 * The voice slots as onboarding and Settings show them. Each shows the accent of the voice that
 * plays; until the voices service answers, the slot's preferred accent stands in.
 */

const SLOTS: readonly Voice[] = [
    slot("theo", "Theo", "en-GB", "British English"),
    slot("maren", "Maren", "en-US", "US English"),
    slot("priya", "Priya", "en-IN", "Indian English"),
    slot("kofi", "Kofi", "en-ZA", "South African English"),
    slot("ada", "Ada", "en-US", "US English"),
    slot("lin", "Lin", "en-AU", "Australian English"),
];

function slot(id: string, name: string, locale: string, accent: string): Voice {
    return { id, name, locale, accent, available: true, quality: "default", engineVoiceId: null };
}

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
