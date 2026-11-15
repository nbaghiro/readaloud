import { fetchPaper } from "@readaloud/arxiv/fetch-paper";
import { ServiceError } from "@readaloud/core/service-error";
import { OFFLINE_MESSAGE } from "./api.ts";
import { BRAND } from "./brand.ts";
import type { ArxivPaperSource } from "./device-ingest.ts";
import { networkFlags } from "./network-flags.ts";

/** An arXiv paper fetched from arXiv and parsed on the phone. */
export const liveArxivPaper: ArxivPaperSource = async (arxivId, version, { signal, step }) => {
    const flags = networkFlags();
    if (flags.offline) throw new ServiceError("network", OFFLINE_MESSAGE);
    if (flags.slow) {
        step("fetch");
        await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    const paper = await fetchPaper(
        { id: arxivId, version },
        {
            id: "live",
            signal,
            userAgent: `${BRAND.name}/0.1`,
            onStage: (stage) => {
                if (stage === "metadata") step("fetch");
                if (stage === "parse") step("read");
            },
        },
    );
    return paper.document;
};
