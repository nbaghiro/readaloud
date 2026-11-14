import { fetchPaper } from "@readaloud/arxiv/fetch-paper";
import { BRAND } from "./brand.ts";
import type { ArxivPaperSource } from "./fake-ingest.ts";

/** A paper that isn't in the fixtures, fetched from arXiv and parsed on the phone. */
export const liveArxivPaper: ArxivPaperSource = async (arxivId, version, { signal, step }) => {
    const paper = await fetchPaper(
        { id: arxivId, version },
        {
            id: "live",
            signal,
            userAgent: `${BRAND.name}/0.1 (development build)`,
            onStage: (stage) => {
                if (stage === "metadata") step("fetch");
                if (stage === "parse") step("read");
            },
        },
    );
    return paper.document;
};
