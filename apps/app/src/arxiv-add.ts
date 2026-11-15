import type { IngestJob } from "@readaloud/core/ingest";
import { isServiceError } from "@readaloud/core/service-error";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { backend } from "./backend.ts";
import { useJobs, useLibraryItems } from "./library.ts";
import { trackJob } from "./sync.ts";
import type { ToastState } from "./toast.tsx";

export type AddState = "added" | "adding" | "add";

const FAILED = "arXiv didn't answer. Try again in a minute.";

/**
 * Starts adding an arXiv paper by id or link and follows the job, which syncs the library when
 * it's done. Rejects with a `ServiceError` (`plan_limit` when the plan's limit is reached).
 */
export async function addArxivPaper(ref: string): Promise<IngestJob> {
    const job = await backend.ingest.start({ kind: "arxiv", ref });
    trackJob(job);
    return job;
}

/**
 * Adding an arXiv paper in place, from a row's add button, without opening Processing: the button
 * turns into a spinner while the paper is fetched and parsed, and the toast says when it's in the
 * library or why it couldn't be added. A paper already in the library opens instead.
 */
export function useArxivAdd(toast: ToastState): {
    state: (arxivId: string) => AddState;
    add: (arxivId: string) => Promise<void>;
} {
    const items = useLibraryItems();
    const jobs = useJobs();
    const [starting, setStarting] = useState<ReadonlySet<string>>(new Set());
    const watched = useRef(new Map<string, string>());

    const inLibrary = useMemo(
        () => new Set(items.map((item) => item.arxivId).filter((id) => id !== null)),
        [items],
    );
    const jobFor = useMemo(() => {
        const map = new Map<string, IngestJob>();
        for (const job of [...jobs].reverse()) {
            if (job.input.kind === "arxiv") map.set(job.input.ref, job);
        }
        return map;
    }, [jobs]);

    useEffect(() => {
        for (const [jobId, ref] of watched.current) {
            const job = jobs.find((candidate) => candidate.id === jobId);
            if (job === undefined || job.state === "queued" || job.state === "running") continue;
            watched.current.delete(jobId);
            if (job.state === "done") {
                toast.show("Added to your library", "check");
            } else if (job.error !== null) toast.show(job.error.message);
            else if (job.state === "cancelled") toast.show(`${ref} wasn't added.`);
        }
    }, [jobs, toast]);

    const state = (arxivId: string): AddState => {
        if (inLibrary.has(arxivId)) return "added";
        if (starting.has(arxivId)) return "adding";
        const job = jobFor.get(arxivId);
        if (job !== undefined && (job.state === "queued" || job.state === "running")) {
            return "adding";
        }
        return "add";
    };

    const add = async (arxivId: string) => {
        if (inLibrary.has(arxivId)) {
            const item = items.find((candidate) => candidate.arxivId === arxivId);
            if (item !== undefined) {
                router.push({ pathname: "/reader/[id]", params: { id: item.id } });
            }
            return;
        }
        setStarting((current) => new Set(current).add(arxivId));
        try {
            const job = await addArxivPaper(arxivId);
            watched.current.set(job.id, arxivId);
        } catch (error) {
            if (isServiceError(error, "plan_limit")) router.push("/paywall");
            else toast.show(isServiceError(error) ? error.message : FAILED);
        } finally {
            setStarting((current) => {
                const next = new Set(current);
                next.delete(arxivId);
                return next;
            });
        }
    };

    return { state, add };
}
