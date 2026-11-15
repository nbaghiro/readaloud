import type { IngestJob } from "./ingest.ts";

/** A running step counts part-way, so the rule moves while a long download is under way. */
const RUNNING_SHARE = 0.4;

/**
 * How far the progress rule reaches, from the same steps the screen ticks. A service's own
 * `progress` can move the rule within the running step, never past or behind the ticks.
 */
export function jobFraction(job: IngestJob): number {
    if (job.state === "done") return 1;
    const total = job.steps.length;
    if (total === 0) return Math.min(1, Math.max(0, job.progress));
    const done = job.steps.filter((step) => step.state === "done").length;
    const running = job.steps.some((step) => step.state === "running");
    const floor = (done + (running ? RUNNING_SHARE : 0)) / total;
    const ceiling = running ? (done + 1) / total : floor;
    return Math.min(ceiling, Math.max(floor, job.progress));
}
