import { ServiceError } from "@readaloud/core/service-error";
import type { Voice, VoicesService } from "@readaloud/core/voices";
import { Directory, Paths } from "expo-file-system";
import { Narrate, type SystemVoice } from "../modules/narrate/narrate.ts";
import { narrateErrorMessage } from "../modules/narrate/narrate-error.ts";
import { accentName, resolveSlots, VOICE_SLOTS } from "./voice-slots.ts";

/** The system voices on this phone, resolved into the six slots once per launch. */

const SAMPLE = "Each query attends only to the blocks a router selects.";

let resolving: Promise<{ slots: Voice[]; engines: Map<string, SystemVoice> }> | null = null;

function resolve(): Promise<{ slots: Voice[]; engines: Map<string, SystemVoice> }> {
    resolving ??= Narrate.listVoices().then(
        (voices) => {
            const engines = new Map<string, SystemVoice>();
            const slots = resolveSlots(voices).map(({ slot, voice }): Voice => {
                if (voice !== null) engines.set(slot.id, voice);
                return {
                    id: slot.id,
                    name: slot.name,
                    locale: voice?.language ?? slot.locale,
                    accent: accentName(voice?.language ?? slot.locale),
                    available: voice !== null,
                    quality: voice?.quality ?? "default",
                    engineVoiceId: voice?.identifier ?? null,
                };
            });
            return { slots, engines };
        },
        (error: unknown) => {
            resolving = null;
            throw new ServiceError("unknown", narrateErrorMessage(error));
        },
    );
    return resolving;
}

const UNAVAILABLE =
    "This voice isn't on your iPhone. Download more voices in Settings, Accessibility, Spoken Content.";

/** The system voice a slot plays with. Rejects with `not_found` when none is installed. */
export async function engineVoice(voiceId: string): Promise<SystemVoice> {
    const { engines } = await resolve();
    const voice = engines.get(voiceId) ?? engines.get(VOICE_SLOTS[0]?.id ?? "");
    if (voice === undefined) throw new ServiceError("not_found", UNAVAILABLE);
    return voice;
}

/** An absolute path from a file system URI. */
export function plainPath(uri: string): string {
    return decodeURIComponent(uri.replace(/^file:\/\//, "")).replace(/\/$/, "");
}

export const deviceVoices: VoicesService = {
    async list() {
        return (await resolve()).slots;
    },
    async sample(voiceId) {
        const { engines } = await resolve();
        const engine = engines.get(voiceId);
        if (engine === undefined) throw new ServiceError("not_found", UNAVAILABLE);
        const directory = new Directory(
            Paths.cache,
            "narration",
            "samples",
            voiceId,
            engine.identifier.replace(/[^\w.-]/g, "_"),
        );
        try {
            const rendered = await Narrate.renderSection({
                key: `sample/${voiceId}`,
                directory: plainPath(directory.uri),
                voice: engine.identifier,
                utterances: [{ id: "sample", text: SAMPLE, pauseAfterMs: 0 }],
            });
            return { audioFile: rendered.audioFile, durationMs: rendered.durationMs };
        } catch (error) {
            throw new ServiceError("unknown", narrateErrorMessage(error));
        }
    },
};
