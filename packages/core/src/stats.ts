import type { Document } from "./document.ts";
import type { IngestFindings } from "./ingest.ts";
import { blockSentences } from "./reading-order.ts";

/** What a parsed document holds, for "Choose what to hear". The abstract isn't counted. */
export function documentStats(doc: Document): IngestFindings {
    const findings: IngestFindings = {
        sections: doc.sections.filter((section) => section.kind !== "abstract").length,
        equations: 0,
        algorithms: 0,
        figures: 0,
        tables: 0,
        citations: 0,
        hasReferences: doc.references.length > 0,
    };
    for (const section of doc.sections) {
        for (const block of section.blocks) {
            if (block.type === "equation") findings.equations += 1;
            if (block.type === "algorithm") findings.algorithms += 1;
            if (block.type === "figure") findings.figures += 1;
            if (block.type === "table") findings.tables += 1;
            for (const sentence of blockSentences(block)) {
                findings.citations += sentence.spans.filter(
                    (span) => span.kind === "citation",
                ).length;
            }
        }
    }
    return findings;
}

function count(n: number, one: string, many: string): string {
    return `${n} ${n === 1 ? one : many}`;
}

/** "Found 6 sections, 1 equation, 1 algorithm, 1 figure and a reference list." */
export function findingsSentence(findings: IngestFindings): string {
    const parts = [count(findings.sections, "section", "sections")];
    if (findings.equations > 0) parts.push(count(findings.equations, "equation", "equations"));
    if (findings.algorithms > 0) parts.push(count(findings.algorithms, "algorithm", "algorithms"));
    if (findings.figures > 0) parts.push(count(findings.figures, "figure", "figures"));
    if (findings.tables > 0) parts.push(count(findings.tables, "table", "tables"));
    if (findings.hasReferences) parts.push("a reference list");
    const last = parts.pop() ?? "";
    return `Found ${parts.length > 0 ? `${parts.join(", ")} and ${last}` : last}.`;
}
