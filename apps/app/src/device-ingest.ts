import { parseArxivId } from "@readaloud/arxiv/arxiv-id";
import type { Document } from "@readaloud/core/document";
import type {
    IngestInput,
    IngestJob,
    IngestService,
    IngestState,
    IngestStep,
} from "@readaloud/core/ingest";
import type { LibraryItem } from "@readaloud/core/library-sync";
import { routeIngest, type IngestRoute } from "@readaloud/core/ingest-route";
import { documentFromText } from "@readaloud/core/paste";
import { canAddDocument, FREE_DOCUMENT_LIMIT } from "@readaloud/core/plan";
import type { PlanState } from "@readaloud/core/purchases";
import { ServiceError } from "@readaloud/core/service-error";
import { documentStats } from "@readaloud/core/stats";
import { newId } from "./ids.ts";
import { DISK_FULL_MESSAGE, toStorageError } from "./storage-error.ts";

/**
 * Adding papers. arXiv papers are fetched and parsed on the phone and pasted text is parsed on the
 * phone; the finished document goes to the API, which stores it, checks the plan and adds the
 * library item, so the paper reaches the library through the next pull. Every other source ends in
 * `needs_server` with a message saying what to do instead. Jobs run in the app process; one left
 * running when the app quits is reported as failed afterwards.
 */

type StepId = IngestStep["id"];

/** Fetches and parses one arXiv paper on the phone, reporting each step as it starts. */
export type ArxivPaperSource = (
    arxivId: string,
    version: string | null,
    hooks: { signal: AbortSignal; step: (id: StepId) => void },
) => Promise<Document>;

export type DeviceIngestOptions = {
    planState: () => Promise<PlanState>;
    arxivPaper: ArxivPaperSource;
    /** The library on the phone, to find a paper that's already there. */
    libraryItems: () => LibraryItem[];
    /** Hands a finished document to the server, which adds it to the library. */
    addDocument: (document: Document, signal: AbortSignal) => Promise<LibraryItem>;
    /** A job as the phone last recorded it, for jobs from before a restart. */
    storedJob: (jobId: string) => IngestJob | null;
};

const ARXIV_STEPS: [StepId, string][] = [
    ["fetch", "Downloading the paper"],
    ["read", "Reading the text"],
    ["structure", "Finding sections and equations"],
    ["mark", "Marking citations and references"],
];
const PASTE_STEPS: [StepId, string][] = [
    ["read", "Reading the text"],
    ["structure", "Finding sections"],
];

const MESSAGES = {
    planLimit: `Your plan includes ${FREE_DOCUMENT_LIMIT} papers. Start a plan to add more.`,
    network: "The paper couldn't be downloaded. Check your connection and try again.",
    parse: "This paper's HTML couldn't be read. You can try again, or paste the text instead.",
    interrupted: "Adding this paper stopped when the app closed. Try again.",
    notRetryable: "Only a job that failed can be tried again.",
    missing: "That job couldn't be found.",
};

const DAY = 86_400_000;

function stepsFor(route: IngestRoute): IngestStep[] {
    const list = route.kind === "arxiv" ? ARXIV_STEPS : route.kind === "paste" ? PASTE_STEPS : [];
    return list.map(([id, label]) => ({ id, label, state: "waiting", ms: null }));
}

function isEnded(state: IngestState): boolean {
    return state !== "queued" && state !== "running";
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createDeviceIngest(options: DeviceIngestOptions): IngestService {
    const jobs = new Map<string, IngestJob>();
    const watchers = new Map<string, Set<(job: IngestJob) => void>>();
    const running = new Map<string, AbortController>();

    const save = (job: IngestJob): IngestJob => {
        const updated: IngestJob = { ...job, updatedAt: Date.now() };
        jobs.set(updated.id, updated);
        for (const listener of watchers.get(job.id) ?? []) listener(updated);
        if (isEnded(updated.state)) watchers.delete(job.id);
        return updated;
    };

    /** A job from memory, or as stored before a restart, when an unfinished one can't go on. */
    const find = (jobId: string): IngestJob => {
        const known = jobs.get(jobId);
        if (known !== undefined) return known;
        const stored = options.storedJob(jobId);
        if (stored === null) throw new ServiceError("not_found", MESSAGES.missing);
        if (isEnded(stored.state)) return stored;
        return save({
            ...stored,
            state: "failed",
            error: { code: "interrupted", message: MESSAGES.interrupted },
        });
    };

    const existingArxiv = (arxivId: string) =>
        options.libraryItems().find((item) => item.arxivId === arxivId) ?? null;

    /** Runs a job's steps to the end, saving each change. Never rejects. */
    const run = async (initial: IngestJob, route: IngestRoute) => {
        const controller = new AbortController();
        running.set(initial.id, controller);
        let job = save({ ...initial, state: "running" });
        let current: StepId | null = null;
        let stepStarted = Date.now();

        const finishStep = () => {
            if (current === null) return;
            const id = current;
            const ms = Date.now() - stepStarted;
            const steps = job.steps.map((step) =>
                step.id === id ? { ...step, state: "done" as const, ms } : step,
            );
            const done = steps.filter((step) => step.state === "done").length;
            job = save({ ...job, steps, progress: done / Math.max(1, steps.length) });
            current = null;
        };
        const startStep = (id: StepId) => {
            if (controller.signal.aborted) throw new ServiceError("cancelled", "Cancelled.");
            finishStep();
            current = id;
            stepStarted = Date.now();
            job = save({
                ...job,
                steps: job.steps.map((step) =>
                    step.id === id ? { ...step, state: "running" } : step,
                ),
            });
        };

        try {
            let doc: Document;
            if (route.kind === "arxiv") {
                doc = await options.arxivPaper(route.arxivId, route.version, {
                    signal: controller.signal,
                    step: (id) => {
                        if (id !== current && !controller.signal.aborted) startStep(id);
                    },
                });
                startStep("structure");
                startStep("mark");
            } else if (route.kind === "paste") {
                startStep("read");
                doc = documentFromText(route.text, { id: newId(), title: route.title });
                await wait(300);
                startStep("structure");
                await wait(300);
            } else {
                return;
            }
            if (controller.signal.aborted) throw new ServiceError("cancelled", "Cancelled.");
            const item = await options.addDocument(doc, controller.signal);
            finishStep();
            job = save({
                ...job,
                state: "done",
                progress: 1,
                documentId: item.id,
                findings: documentStats(doc),
            });
        } catch (raw) {
            const error = controller.signal.aborted
                ? new ServiceError("cancelled", "Cancelled.")
                : toJobError(raw);
            const steps = job.steps.map((step) =>
                step.id === current ? { ...step, state: "failed" as const } : step,
            );
            const state: IngestState =
                error.code === "cancelled"
                    ? "cancelled"
                    : error.code === "needs_server"
                      ? "needs_server"
                      : "failed";
            job = save({
                ...job,
                state,
                steps,
                error: state === "cancelled" ? null : { code: error.code, message: error.message },
            });
        } finally {
            running.delete(initial.id);
        }
    };

    /** A paper already in the library: the job ends at once, pointing at the copy that's there. */
    const found = (job: IngestJob, item: LibraryItem): IngestJob =>
        save({
            ...job,
            state: "done",
            progress: 1,
            steps: job.steps.map((step) => ({ ...step, state: "done", ms: 0 })),
            documentId: item.id,
        });

    const launch = async (input: IngestInput, jobId: string, createdAt: number) => {
        const route = routeIngest(input, parseArxivId);
        if (route.kind === "invalid") throw new ServiceError("invalid", route.message);
        const existing = route.kind === "arxiv" ? existingArxiv(route.arxivId) : null;
        // A paper already in the library is found again, not added, so the plan doesn't apply.
        if (route.kind !== "needs_server" && existing === null) {
            const state = await options.planState();
            if (!canAddDocument(state, options.libraryItems().length)) {
                throw new ServiceError("plan_limit", MESSAGES.planLimit);
            }
        }
        const job = save({
            id: jobId,
            input,
            state: route.kind === "needs_server" ? "needs_server" : "queued",
            steps: stepsFor(route),
            progress: 0,
            documentId: null,
            findings: null,
            error:
                route.kind === "needs_server"
                    ? { code: "needs_server", message: route.message }
                    : null,
            createdAt,
            updatedAt: createdAt,
        });
        if (existing !== null) return found(job, existing);
        if (job.state === "queued") run(job, route).catch(() => undefined);
        return job;
    };

    return {
        start: (input) => launch(input, newId(), Date.now()),

        get: async (jobId) => find(jobId),

        list: async () => {
            const since = Date.now() - DAY;
            return [...jobs.values()]
                .filter((job) => !isEnded(job.state) || job.updatedAt > since)
                .sort((a, b) => b.createdAt - a.createdAt);
        },

        cancel: async (jobId) => {
            const job = find(jobId);
            if (isEnded(job.state)) return;
            const controller = running.get(jobId);
            if (controller !== undefined) controller.abort();
            else save({ ...job, state: "cancelled" });
        },

        retry: async (jobId) => {
            const previous = find(jobId);
            if (previous.state !== "failed" && previous.state !== "cancelled") {
                throw new ServiceError("conflict", MESSAGES.notRetryable);
            }
            return launch(previous.input, jobId, previous.createdAt);
        },

        watch: (jobId, listener) => {
            const listeners = watchers.get(jobId) ?? new Set();
            listeners.add(listener);
            watchers.set(jobId, listeners);
            const current = jobs.get(jobId);
            // The current state straight away, as the first poll of a server version would.
            if (current !== undefined) setTimeout(() => listener(current), 0);
            return () => {
                listeners.delete(listener);
                if (listeners.size === 0) watchers.delete(jobId);
            };
        },
    };
}

/** Keeps service errors (plan limit, offline); maps the parser's failures to a plain message. */
function toJobError(error: unknown): ServiceError {
    if (error instanceof ServiceError) {
        if (error.code === "network") return new ServiceError("network", MESSAGES.network);
        return error;
    }
    if (error instanceof TypeError && /network|fetch/i.test(error.message)) {
        return new ServiceError("network", MESSAGES.network);
    }
    const mapped = toStorageError(error);
    if (mapped.message === DISK_FULL_MESSAGE) return mapped;
    return new ServiceError("unknown", MESSAGES.parse);
}
