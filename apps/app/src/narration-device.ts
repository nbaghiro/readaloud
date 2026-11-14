import {
    narrationKey,
    type NarrationAudio,
    type NarrationRequest,
    type NarrationService,
    type UtteranceTiming,
} from "@readaloud/core/narration";
import { ServiceError } from "@readaloud/core/service-error";
import { Directory, File, Paths } from "expo-file-system";
import { Narrate } from "../modules/narrate/narrate.ts";
import { narrateErrorCode, narrateErrorMessage } from "../modules/narrate/narrate-error.ts";
import { database } from "./database.ts";
import { plainPath } from "./plain-path.ts";
import { engineVoice } from "./voices-device.ts";

/**
 * Narration with the system voices through the `narrate` module. Each render is cached under
 * `<Caches>/narration/<documentId>/<sectionId>/<voiceId>/<settingsVersion>/` and recorded in the
 * `narration_cache` table, which keeps the cache under 1 GB by removing what was played longest ago.
 */

const LIMIT_BYTES = 1024 * 1024 * 1024;

type CacheRow = { key: string; directory: string; duration_ms: number };

function folder(request: NarrationRequest): Directory {
    return new Directory(
        Paths.cache,
        "narration",
        request.documentId,
        request.sectionId,
        request.voiceId,
        request.settingsVersion,
    );
}

function toServiceError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error;
    const code = narrateErrorCode(error);
    return new ServiceError(
        code === "ERR_NARRATE_CANCELLED" ? "cancelled" : "unknown",
        narrateErrorMessage(error),
    );
}

async function readCached(key: string): Promise<NarrationAudio | null> {
    const row = database().getFirstSync<CacheRow>(
        "SELECT key, directory, duration_ms FROM narration_cache WHERE key = ? AND deleted_at IS NULL",
        key,
    );
    if (row === null) return null;
    const audio = new File(row.directory, "audio.m4a");
    const timings = new File(row.directory, "timings.json");
    if (!audio.exists || !timings.exists) {
        database().runSync("DELETE FROM narration_cache WHERE key = ?", key);
        return null;
    }
    const utterances = JSON.parse(await timings.text()) as UtteranceTiming[];
    return { key, audioFile: plainPath(audio.uri), durationMs: row.duration_ms, utterances };
}

function prune(): void {
    const db = database();
    const total =
        db.getFirstSync<{ bytes: number | null }>("SELECT SUM(bytes) AS bytes FROM narration_cache")
            ?.bytes ?? 0;
    if (total <= LIMIT_BYTES) return;
    let over = total - LIMIT_BYTES;
    const rows = db.getAllSync<{ key: string; directory: string; bytes: number }>(
        "SELECT key, directory, bytes FROM narration_cache ORDER BY COALESCE(last_played_at, created_at)",
    );
    for (const row of rows) {
        if (over <= 0) break;
        const directory = new Directory(row.directory);
        if (directory.exists) directory.delete();
        db.runSync("DELETE FROM narration_cache WHERE key = ?", row.key);
        over -= row.bytes;
    }
}

/** Renders in progress by key, so a second caller shares the first one's work. */
const rendering = new Map<string, Promise<NarrationAudio>>();

async function render(key: string, request: NarrationRequest): Promise<NarrationAudio> {
    const cached = await readCached(key);
    if (cached !== null) return cached;
    const engine = await engineVoice(request.voiceId);
    const directory = folder(request);
    try {
        const rendered = await Narrate.renderSection({
            key,
            directory: plainPath(directory.uri),
            voice: engine.identifier,
            utterances: request.utterances.map((utterance) => ({
                id: utterance.id,
                text: utterance.text,
                pauseAfterMs: utterance.pauseAfterMs ?? 250,
            })),
        });
        const now = Date.now();
        const bytes = new File(rendered.audioFile).size + new File(rendered.timingsFile).size;
        database().runSync(
            `INSERT OR REPLACE INTO narration_cache (key, document_id, section_id, voice_id,
                    engine_voice_id, settings_version, directory, duration_ms, bytes, last_played_at,
                    created_at, updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
            key,
            request.documentId,
            request.sectionId,
            request.voiceId,
            engine.identifier,
            request.settingsVersion,
            directory.uri,
            Math.round(rendered.durationMs),
            bytes,
            now,
            now,
            now,
        );
        prune();
        return {
            key,
            audioFile: rendered.audioFile,
            durationMs: rendered.durationMs,
            utterances: rendered.utterances,
        };
    } catch (error) {
        throw toServiceError(error);
    }
}

export const deviceNarration: NarrationService = {
    async cached(request) {
        return readCached(narrationKey(request));
    },

    async render(request, onProgress) {
        const key = narrationKey(request);
        const subscription = Narrate.addListener("renderProgress", (event) => {
            if (event.key === key) onProgress?.(event.fraction);
        });
        try {
            let work = rendering.get(key);
            if (work === undefined) {
                work = render(key, request).finally(() => rendering.delete(key));
                rendering.set(key, work);
            }
            return await work;
        } finally {
            subscription.remove();
        }
    },

    async played(key) {
        database().runSync(
            "UPDATE narration_cache SET last_played_at = ? WHERE key = ?",
            Date.now(),
            key,
        );
    },

    async cancel(key) {
        await Narrate.cancelRender(key);
    },

    async stats() {
        const row = database().getFirstSync<{ sections: number; bytes: number | null }>(
            "SELECT COUNT(*) AS sections, SUM(bytes) AS bytes FROM narration_cache",
        );
        return { sections: row?.sections ?? 0, bytes: row?.bytes ?? 0 };
    },

    async clear() {
        const directory = new Directory(Paths.cache, "narration");
        if (directory.exists) directory.delete();
        database().runSync("DELETE FROM narration_cache");
    },
};
