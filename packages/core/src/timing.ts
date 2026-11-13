/** Speaking rate assumed until a voice's own rate has been measured. */
export const WORDS_PER_MINUTE = 165;

/** How long `words` take at `speed`, in milliseconds. */
export function durationMs(words: number, speed: number, wpm: number = WORDS_PER_MINUTE): number {
    if (words <= 0 || speed <= 0 || wpm <= 0) return 0;
    return (words / (wpm * speed)) * 60_000;
}

/** Whole minutes for "31 min", at least 1 when there's anything to read. */
export function minutes(words: number, speed: number, wpm: number = WORDS_PER_MINUTE): number {
    if (words <= 0) return 0;
    return Math.max(1, Math.round(durationMs(words, speed, wpm) / 60_000));
}

/** "0:42", "12:05", "1:02:09". */
export function formatClock(ms: number): string {
    const total = Math.max(0, Math.round(ms / 1000));
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const ss = String(secs).padStart(2, "0");
    if (hours > 0) return `${hours}:${String(mins).padStart(2, "0")}:${ss}`;
    return `${mins}:${ss}`;
}

/** When listening ends if it carries on from `now`, in milliseconds since 1970. */
export function finishTime(now: number, msLeft: number): number {
    return now + Math.max(0, msLeft);
}
