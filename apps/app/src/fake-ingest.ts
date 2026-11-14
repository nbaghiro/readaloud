import { parseArxivId } from "@readaloud/arxiv/arxiv-id";
import type { Document } from "@readaloud/core/document";
import type {
    IngestInput,
    IngestJob,
    IngestService,
    IngestState,
    IngestStep,
} from "@readaloud/core/ingest";
import { routeIngest, type IngestRoute } from "@readaloud/core/ingest-route";
import { documentFromText } from "@readaloud/core/paste";
import { canAddDocument, FREE_DOCUMENT_LIMIT } from "@readaloud/core/plan";
import type { PlanState } from "@readaloud/core/purchases";
import { ServiceError } from "@readaloud/core/service-error";
import { documentStats } from "@readaloud/core/stats";
import type { SQLiteDatabase } from "expo-sqlite";
import { demoFixtures } from "./demo-fixtures.ts";
import {
    countServerItems,
    findServerItemByArxiv,
    itemFor,
    putServerDocument,
    putServerRecord,
} from "./fake-library-sync.ts";
import {
    authorize,
    call,
    offline,
    serverDatabase,
    serverDocumentFile,
    toFakeError,
    wait,
} from "./fake-server.ts";
import { newId } from "./ids.ts";
import { DISK_FULL_MESSAGE } from "./storage-error.ts";

/**
 * Adding papers. Jobs run in the app process and are kept in `server_jobs`, so the screens see
 * the same job API a server will offer. arXiv papers in the demo fixtures are copied; any other
 * arXiv paper is fetched and parsed on the phone; pasted text is parsed on the phone; everything
 * else ends in `needs_server` with a message saying what to do instead.
 */

type StepId = IngestStep["id"];

/** Fetches and parses one arXiv paper on the phone, reporting each step as it starts. */
export type ArxivPaperSource = (
    arxivId: string,
    version: string | null,
    hooks: { signal: AbortSignal; step: (id: StepId) => void },
) => Promise<Document>;

export type FakeIngestOptions = {
    planState: () => Promise<PlanState>;
    /** Null leaves live papers failing with a plain message. */
    arxivPaper: ArxivPaperSource | null;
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
/** Short waits for a fixture copy, so the Processing screen shows each step. */
const FIXTURE_WAITS: Record<StepId, number> = { fetch: 400, read: 1500, structure: 800, mark: 600 };

const MESSAGES = {
    planLimit: `Your plan includes ${FREE_DOCUMENT_LIMIT} papers. Start a plan to add more.`,
    network: "The paper couldn't be downloaded. Check your connection and try again.",
    parse: "This paper's HTML couldn't be read. You can try again, or paste the text instead.",
    unavailable:
        "This paper can't be added in this build yet. Papers already in the demo library can be added, or you can paste the text instead.",
    interrupted: "Adding this paper stopped when the app closed. Try again.",
    notRetryable: "Only a job that failed can be tried again.",
    missing: "That job couldn't be found.",
};

type JobRow = {
    id: string;
    input_json: string;
    state: IngestState;
    steps_json: string;
    progress: number;
    document_id: string | null;
    findings_json: string | null;
    error_json: string | null;
    created_at: number;
    updated_at: number;
};

function toJob(row: JobRow): IngestJob {
    return {
        id: row.id,
        input: JSON.parse(row.input_json) as IngestInput,
        state: row.state,
        steps: JSON.parse(row.steps_json) as IngestStep[],
        progress: row.progress,
        documentId: row.document_id,
        findings: row.findings_json === null ? null : JSON.parse(row.findings_json),
        error: row.error_json === null ? null : JSON.parse(row.error_json),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

function stepsFor(route: IngestRoute): IngestStep[] {
    const list = route.kind === "arxiv" ? ARXIV_STEPS : route.kind === "paste" ? PASTE_STEPS : [];
    return list.map(([id, label]) => ({ id, label, state: "waiting", ms: null }));
}

function isEnded(state: IngestState): boolean {
    return state !== "queued" && state !== "running";
}

const parseArxiv = (ref: string) => parseArxivId(ref);

export function createFakeIngest(options: FakeIngestOptions): IngestService {
    const watchers = new Map<string, Set<(job: IngestJob) => void>>();
    const running = new Map<string, AbortController>();
    let recovered: Promise<void> | null = null;

    /** Jobs left running when the app last quit can't finish; they're marked failed once. */
    const recover = (db: SQLiteDatabase) => {
        recovered ??= db
            .runAsync(
                "UPDATE server_jobs SET state = 'failed', error_json = ?, updated_at = ? WHERE state IN ('queued', 'running')",
                JSON.stringify({ code: "interrupted", message: MESSAGES.interrupted }),
                Date.now(),
            )
            .then(() => undefined);
        return recovered;
    };

    const save = async (db: SQLiteDatabase, job: IngestJob) => {
        const updated: IngestJob = { ...job, updatedAt: Date.now() };
        await db.runAsync(
            `UPDATE server_jobs SET state = ?, steps_json = ?, progress = ?, document_id = ?,
                findings_json = ?, error_json = ?, updated_at = ? WHERE id = ?`,
            updated.state,
            JSON.stringify(updated.steps),
            updated.progress,
            updated.documentId,
            updated.findings === null ? null : JSON.stringify(updated.findings),
            updated.error === null ? null : JSON.stringify(updated.error),
            updated.updatedAt,
            updated.id,
        );
        for (const listener of watchers.get(job.id) ?? []) listener(updated);
        if (isEnded(updated.state)) watchers.delete(job.id);
        return updated;
    };

    const insert = async (db: SQLiteDatabase, accountId: string, job: IngestJob) => {
        await db.runAsync(
            `INSERT INTO server_jobs (id, account_id, input_json, state, steps_json, progress, document_id,
                findings_json, error_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
            job.id,
            accountId,
            JSON.stringify(job.input),
            job.state,
            JSON.stringify(job.steps),
            job.progress,
            job.error === null ? null : JSON.stringify(job.error),
            job.createdAt,
            job.updatedAt,
        );
    };

    const checkPlan = async (db: SQLiteDatabase, accountId: string) => {
        const [state, count] = await Promise.all([
            options.planState(),
            countServerItems(db, accountId),
        ]);
        if (!canAddDocument(state, count)) throw new ServiceError("plan_limit", MESSAGES.planLimit);
    };

    /** Runs a job's steps to the end, saving each change. Never rejects. */
    const run = async (accountId: string, initial: IngestJob, route: IngestRoute) => {
        const db = await serverDatabase();
        const controller = new AbortController();
        running.set(initial.id, controller);
        let job = await save(db, { ...initial, state: "running" });
        let current: StepId | null = null;
        let stepStarted = Date.now();

        const finishStep = async () => {
            if (current === null) return;
            const id = current;
            const ms = Date.now() - stepStarted;
            const steps = job.steps.map((step) =>
                step.id === id ? { ...step, state: "done" as const, ms } : step,
            );
            const done = steps.filter((step) => step.state === "done").length;
            job = await save(db, { ...job, steps, progress: done / Math.max(1, steps.length) });
            current = null;
        };
        const startStep = async (id: StepId) => {
            if (controller.signal.aborted) throw new ServiceError("cancelled", "Cancelled.");
            await finishStep();
            current = id;
            stepStarted = Date.now();
            job = await save(db, {
                ...job,
                steps: job.steps.map((step) =>
                    step.id === id ? { ...step, state: "running" } : step,
                ),
            });
        };

        try {
            let doc: Document;
            let source: string;
            const documentId = newId();
            if (route.kind === "arxiv") {
                const existing = await findServerItemByArxiv(db, accountId, route.arxivId);
                const fixture = demoFixtures?.document(route.arxivId) ?? null;
                if (fixture !== null) {
                    for (const [id] of ARXIV_STEPS) {
                        await startStep(id);
                        await wait(FIXTURE_WAITS[id]);
                    }
                    doc = fixture;
                    source = `fixture:${route.arxivId}`;
                } else if (existing === null && options.arxivPaper !== null) {
                    offline();
                    const fetch = options.arxivPaper;
                    let steps = Promise.resolve();
                    doc = await fetch(route.arxivId, route.version, {
                        signal: controller.signal,
                        step: (id) => {
                            steps = steps.then(() => startStep(id)).catch(() => undefined);
                        },
                    });
                    await steps;
                    await startStep("structure");
                    await startStep("mark");
                    source = "file:";
                } else if (existing !== null) {
                    doc = { ...(fixture ?? (await readServerDocument(accountId, existing.id))) };
                    source = "";
                } else {
                    throw new ServiceError("needs_server", MESSAGES.unavailable);
                }
                if (existing !== null) {
                    // Already in the library: the job points at the copy that's there.
                    await finishStep();
                    const steps = job.steps.map((step) => ({
                        ...step,
                        state: "done" as const,
                        ms: step.ms ?? 0,
                    }));
                    job = await save(db, {
                        ...job,
                        state: "done",
                        steps,
                        progress: 1,
                        documentId: existing.id,
                        findings: documentStats(doc),
                    });
                    return;
                }
            } else if (route.kind === "paste") {
                await startStep("read");
                doc = documentFromText(route.text, { id: documentId, title: route.title });
                await wait(300);
                await startStep("structure");
                await wait(300);
                source = "file:";
            } else {
                return;
            }
            if (controller.signal.aborted) throw new ServiceError("cancelled", "Cancelled.");
            const saved: Document = { ...doc, id: documentId };
            if (source === "file:") {
                const file = serverDocumentFile(accountId, documentId);
                file.parentDirectory.create({ intermediates: true, idempotent: true });
                file.write(JSON.stringify(saved));
            }
            await putServerDocument(db, accountId, documentId, source);
            const now = Date.now();
            await putServerRecord(db, accountId, {
                kind: "item",
                id: documentId,
                updatedAt: now,
                deletedAt: null,
                data: itemFor(saved, documentId, now),
            });
            await finishStep();
            job = await save(db, {
                ...job,
                state: "done",
                progress: 1,
                documentId,
                findings: documentStats(saved),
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
            job = await save(db, {
                ...job,
                state,
                steps,
                error: state === "cancelled" ? null : { code: error.code, message: error.message },
            }).catch(() => job);
        } finally {
            running.delete(initial.id);
        }
    };

    const launch = async (
        db: SQLiteDatabase,
        accountId: string,
        input: IngestInput,
        jobId: string,
    ) => {
        const route = routeIngest(input, parseArxiv);
        if (route.kind === "invalid") throw new ServiceError("invalid", route.message);
        // A paper already in the library is found again, not added, so the plan doesn't apply.
        const existing =
            route.kind === "arxiv"
                ? await findServerItemByArxiv(db, accountId, route.arxivId)
                : null;
        if (route.kind !== "needs_server" && existing === null) await checkPlan(db, accountId);
        const now = Date.now();
        const job: IngestJob = {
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
            createdAt: now,
            updatedAt: now,
        };
        return { job, route };
    };

    const getRow = async (db: SQLiteDatabase, accountId: string, jobId: string) => {
        const row = await db.getFirstAsync<JobRow>(
            "SELECT * FROM server_jobs WHERE id = ? AND account_id = ? AND deleted_at IS NULL",
            jobId,
            accountId,
        );
        if (row === null) throw new ServiceError("not_found", MESSAGES.missing);
        return row;
    };

    return {
        start: (input) =>
            call(async (db) => {
                await recover(db);
                const { accountId } = await authorize(db);
                const { job, route } = await launch(db, accountId, input, newId());
                await insert(db, accountId, job);
                if (job.state === "queued") {
                    run(accountId, job, route).catch(() => undefined);
                }
                return job;
            }),

        get: (jobId) =>
            call(async (db) => {
                await recover(db);
                const { accountId } = await authorize(db);
                return toJob(await getRow(db, accountId, jobId));
            }),

        list: () =>
            call(async (db) => {
                await recover(db);
                const { accountId } = await authorize(db);
                const rows = await db.getAllAsync<JobRow>(
                    `SELECT * FROM server_jobs WHERE account_id = ? AND deleted_at IS NULL
                     AND (state IN ('queued', 'running') OR updated_at > ?) ORDER BY created_at DESC`,
                    accountId,
                    Date.now() - 86_400_000,
                );
                return rows.map(toJob);
            }),

        cancel: (jobId) =>
            call(async (db) => {
                const { accountId } = await authorize(db);
                const job = toJob(await getRow(db, accountId, jobId));
                if (isEnded(job.state)) return;
                const controller = running.get(jobId);
                if (controller !== undefined) {
                    controller.abort();
                    return;
                }
                await save(db, { ...job, state: "cancelled" });
            }),

        retry: (jobId) =>
            call(async (db) => {
                await recover(db);
                const { accountId } = await authorize(db);
                const previous = toJob(await getRow(db, accountId, jobId));
                if (previous.state !== "failed" && previous.state !== "cancelled") {
                    throw new ServiceError("conflict", MESSAGES.notRetryable);
                }
                const { job, route } = await launch(db, accountId, previous.input, jobId);
                const reset = await save(db, { ...job, createdAt: previous.createdAt });
                if (reset.state === "queued") {
                    run(accountId, reset, route).catch(() => undefined);
                }
                return reset;
            }),

        watch: (jobId, listener) => {
            const listeners = watchers.get(jobId) ?? new Set();
            listeners.add(listener);
            watchers.set(jobId, listeners);
            // The current state straight away, as the first poll of the HTTP version would.
            serverDatabase()
                .then((db) =>
                    db.getFirstAsync<JobRow>("SELECT * FROM server_jobs WHERE id = ?", jobId),
                )
                .then((row) => {
                    if (row !== null && watchers.get(jobId)?.has(listener)) listener(toJob(row));
                })
                .catch(() => undefined);
            return () => {
                listeners.delete(listener);
                if (listeners.size === 0) watchers.delete(jobId);
            };
        },
    };
}

async function readServerDocument(accountId: string, documentId: string): Promise<Document> {
    const file = serverDocumentFile(accountId, documentId);
    if (!file.exists) throw new ServiceError("not_found", MESSAGES.missing);
    return JSON.parse(await file.text()) as Document;
}

/** Keeps the parser's own messages; maps anything else to the network or parse message. */
function toJobError(error: unknown): ServiceError {
    if (error instanceof ServiceError) {
        if (error.code === "network") return new ServiceError("network", MESSAGES.network);
        return error;
    }
    if (error instanceof TypeError && /network|fetch/i.test(error.message)) {
        return new ServiceError("network", MESSAGES.network);
    }
    const mapped = toFakeError(error);
    if (mapped.message === DISK_FULL_MESSAGE) return mapped;
    return new ServiceError("unknown", MESSAGES.parse);
}
