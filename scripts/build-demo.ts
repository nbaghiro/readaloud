import { DEMO_ACCOUNTS } from "./demo-manifest.ts";

// The demo data build. The contract is in .docs/plan-v1.md under "Demo fixtures".
const papers = new Set(DEMO_ACCOUNTS.flatMap((account) => account.papers.map((p) => p.arxivId)));
console.error(`The demo data build isn't written yet. It will build ${papers.size} papers.`);
process.exitCode = 1;
