import type { IngestInput } from "@readaloud/core/ingest";
import { isServiceError, toServiceError } from "@readaloud/core/service-error";
import { router } from "expo-router";
import { backend } from "./backend.ts";
import { trackJob } from "./sync.ts";

/**
 * Starts adding something and opens its Processing screen. A full plan opens the paywall instead.
 * Resolves with a message for the screen to show when the input can't be used, or null.
 */
export async function startIngest(
    input: IngestInput,
    how: "push" | "replace" = "push",
): Promise<string | null> {
    try {
        const job = await backend.ingest.start(input);
        trackJob(job);
        const href = { pathname: "/job/[id]", params: { id: job.id } } as const;
        if (how === "replace") router.replace(href);
        else router.push(href);
        return null;
    } catch (error) {
        if (isServiceError(error, "plan_limit")) {
            router.push("/paywall");
            return error.message;
        }
        return toServiceError(error).message;
    }
}
