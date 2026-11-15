import { describe, expect, it } from "vitest";
import type { IngestJob, IngestStep } from "./ingest.ts";
import { jobFraction } from "./job-progress.ts";

const step = (id: IngestStep["id"], state: IngestStep["state"]): IngestStep => ({
    id,
    label: id,
    state,
    ms: state === "done" ? 100 : null,
});

const job = (states: IngestStep["state"][], progress = 0, state: IngestJob["state"] = "running") =>
    ({
        id: "J1",
        input: { kind: "arxiv", ref: "1706.03762" },
        state,
        steps: (["fetch", "read", "structure", "mark"] as const).map((id, i) =>
            step(id, states[i] ?? "waiting"),
        ),
        progress,
        documentId: null,
        findings: null,
        error: null,
        createdAt: 0,
        updatedAt: 0,
    }) satisfies IngestJob;

describe("jobFraction", () => {
    it("follows the ticked steps", () => {
        expect(jobFraction(job([]))).toBe(0);
        expect(jobFraction(job(["done", "done"]))).toBe(0.5);
        expect(jobFraction(job(["done", "done", "done", "done"]))).toBe(1);
    });

    it("counts a running step part-way", () => {
        expect(jobFraction(job(["done", "running"]))).toBeCloseTo(0.35);
    });

    it("keeps the service's progress inside the running step", () => {
        expect(jobFraction(job(["done", "running"], 0.45))).toBeCloseTo(0.45);
        expect(jobFraction(job(["done", "running"], 0.9))).toBe(0.5);
        expect(jobFraction(job(["done", "done"], 0.9))).toBe(0.5);
        expect(jobFraction(job(["done", "done", "done"], 0.1))).toBe(0.75);
    });

    it("is full once the job is done", () => {
        expect(jobFraction(job(["done", "done"], 0.5, "done"))).toBe(1);
    });
});
