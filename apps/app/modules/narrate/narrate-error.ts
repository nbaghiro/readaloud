/**
 * The `code` on an error from the module. Show its message with `narrateErrorMessage`.
 * - `ERR_NARRATE_CANCELLED`: `cancelRender` stopped the render.
 * - `ERR_NARRATE_VOICE`: the voice isn't installed.
 * - `ERR_NARRATE_SPACE`: the phone is nearly out of space.
 * - `ERR_NARRATE_RENDER`: the voice failed or stalled.
 * - `ERR_NARRATE_MISSING`: a queued section's files are gone; render it again.
 * - `ERR_NARRATE_EMPTY`: nothing is loaded.
 * - `ERR_NARRATE_NOT_QUEUED`: the key or sentence isn't in the queue.
 * - `ERR_NARRATE_AUDIO`: the audio session or engine couldn't start, as during a call.
 * - `ERR_NARRATE_INVALID`: the arguments were wrong.
 */
export type NarrateErrorCode =
    | "ERR_NARRATE_CANCELLED"
    | "ERR_NARRATE_VOICE"
    | "ERR_NARRATE_SPACE"
    | "ERR_NARRATE_RENDER"
    | "ERR_NARRATE_MISSING"
    | "ERR_NARRATE_EMPTY"
    | "ERR_NARRATE_NOT_QUEUED"
    | "ERR_NARRATE_AUDIO"
    | "ERR_NARRATE_INVALID";

const CODES: readonly string[] = [
    "ERR_NARRATE_CANCELLED",
    "ERR_NARRATE_VOICE",
    "ERR_NARRATE_SPACE",
    "ERR_NARRATE_RENDER",
    "ERR_NARRATE_MISSING",
    "ERR_NARRATE_EMPTY",
    "ERR_NARRATE_NOT_QUEUED",
    "ERR_NARRATE_AUDIO",
    "ERR_NARRATE_INVALID",
];

/** The module's error code, or null for anything else. */
export function narrateErrorCode(error: unknown): NarrateErrorCode | null {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
    return typeof code === "string" && CODES.includes(code) ? (code as NarrateErrorCode) : null;
}

const FALLBACK = "Something went wrong with the narration. Please try again.";

/**
 * The module's message for an error, without the "Calling the 'play' function has failed" line
 * that Expo puts before it, ready to show. Anything else gets a plain fallback.
 */
export function narrateErrorMessage(error: unknown): string {
    if (narrateErrorCode(error) === null || !(error instanceof Error)) return FALLBACK;
    const parts = error.message.split("Caused by: ");
    return parts[parts.length - 1]?.trim() || FALLBACK;
}
