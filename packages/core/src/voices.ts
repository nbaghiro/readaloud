/**
 * The voices offered in the voice sheet. There are six slots; each resolves to a real voice when
 * listed (a system voice today). Which voices ship is still open; see `.docs/plan-v1.md`.
 */

export type Voice = {
    /** The slot id, stable across devices: "theo", "maren" and so on. */
    id: string;
    name: string;
    /** BCP 47, as resolved: "en-GB". */
    locale: string;
    /** "British English". Describes the voice that actually plays. */
    accent: string;
    /** False when no voice for the slot is installed. */
    available: boolean;
    quality: "default" | "enhanced" | "premium" | "cloud";
    /** What the engine calls it, for the dev tools. */
    engineVoiceId: string | null;
};

export interface VoicesService {
    list(): Promise<Voice[]>;
    /** A short sample in that voice, as an absolute path to an audio file. */
    sample(voiceId: string): Promise<{ audioFile: string; durationMs: number }>;
}
