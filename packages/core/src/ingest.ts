import type { Unsubscribe } from "./service-error.ts";

/**
 * Turning something the person adds into a document. Every source goes through the same job API,
 * so a source the server will handle later already has its screens: the job ends in
 * `needs_server` with a message, instead of the source being hidden.
 */

export type IngestInput =
    /** An arXiv id ("1706.03762", "math/0211159") or any arxiv.org link. */
    | { kind: "arxiv"; ref: string }
    | { kind: "doi"; doi: string }
    | { kind: "url"; url: string }
    | { kind: "paste"; text: string; title?: string }
    /** `fileUri` is a `file://` URI from the document picker, copied into the app's caches. */
    | { kind: "pdf"; fileUri: string; fileName: string; bytes: number }
    | { kind: "scan"; pageUris: string[] };

export type IngestState = "queued" | "running" | "done" | "failed" | "needs_server" | "cancelled";

export type IngestStep = {
    id: "fetch" | "read" | "structure" | "mark";
    /** "Downloading the PDF", "Reading the text on each page" and so on, from the design. */
    label: string;
    state: "waiting" | "running" | "done" | "failed";
    /** How long the step took, once done. */
    ms: number | null;
};

export type IngestFindings = {
    sections: number;
    equations: number;
    algorithms: number;
    figures: number;
    tables: number;
    citations: number;
    hasReferences: boolean;
};

export type IngestJob = {
    id: string;
    input: IngestInput;
    state: IngestState;
    steps: IngestStep[];
    /** 0 to 1, for the progress rule. */
    progress: number;
    /** Set when `state` is "done". */
    documentId: string | null;
    findings: IngestFindings | null;
    /** Set for "failed" and "needs_server": what happened and what the person can do. */
    error: { code: string; message: string } | null;
    createdAt: number;
    updatedAt: number;
};

export interface IngestService {
    /** Validates the input and starts a job. Rejects with `invalid` for input it can't use. */
    start(input: IngestInput): Promise<IngestJob>;
    get(jobId: string): Promise<IngestJob>;
    /** Jobs that are running or ended in the last day, newest first. */
    list(): Promise<IngestJob[]>;
    cancel(jobId: string): Promise<void>;
    /** Starts a failed job again with the same input. */
    retry(jobId: string): Promise<IngestJob>;
    /** Calls `listener` on every change until the job ends. The HTTP version polls. */
    watch(jobId: string, listener: (job: IngestJob) => void): Unsubscribe;
}
