import type { ArxivLicense } from "@readaloud/core/document";
import { ServiceError } from "@readaloud/core/service-error";
import { type ArxivEntry, parseAtomFeed } from "./atom-feed.ts";
import { collapse, findFirst, parseXml, textContent } from "./dom.ts";
import { type RequestOptions, getText } from "./request.ts";

/** A paper's metadata from arXiv's API, and its licence from arXiv's OAI-PMH record. */

export type ArxivMetadata = ArxivEntry;

export function metadataUrl(arxivId: string): string {
    return `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
}

export function licenseRecordUrl(arxivId: string): string {
    return `https://oaipmh.arxiv.org/oai?verb=GetRecord&metadataPrefix=arXiv&identifier=oai:arXiv.org:${arxivId}`;
}

const LICENSES: [RegExp, ArxivLicense][] = [
    [/arxiv\.org\/licenses\/nonexclusive-distrib\/1\.0/, "arxiv-nonexclusive-1.0"],
    [/creativecommons\.org\/licenses\/by\/4\.0/, "cc-by-4.0"],
    [/creativecommons\.org\/licenses\/by-sa\/4\.0/, "cc-by-sa-4.0"],
    [/creativecommons\.org\/licenses\/by-nc-sa\/4\.0/, "cc-by-nc-sa-4.0"],
    [/creativecommons\.org\/licenses\/by-nc-nd\/4\.0/, "cc-by-nc-nd-4.0"],
    [/creativecommons\.org\/publicdomain\/zero\/1\.0/, "cc0-1.0"],
];

/** The licence a URL names. Papers from before 2004 often have none recorded. */
export function licenseFromUrl(url: string | null): ArxivLicense {
    if (url === null) return "none";
    return LICENSES.find(([pattern]) => pattern.test(url))?.[1] ?? "none";
}

/** The `<license>` URL in an OAI-PMH arXiv record, or null. */
export function parseLicenseRecord(xml: string): string | null {
    const license = findFirst(parseXml(xml), (e) => e.name === "license");
    if (license === null) return null;
    const url = collapse(textContent(license));
    return url === "" ? null : url;
}

export async function fetchMetadata(
    arxivId: string,
    options: RequestOptions = {},
): Promise<ArxivMetadata> {
    const { status, body } = await getText(metadataUrl(arxivId), options);
    if (status !== 200)
        throw new ServiceError("network", "arXiv didn't answer. Try again in a minute.");
    const entry = parseAtomFeed(body).find((e) => e.arxivId === arxivId);
    if (entry === undefined)
        throw new ServiceError("not_found", "arXiv has no paper with that id.");
    return entry;
}

export async function fetchLicense(
    arxivId: string,
    options: RequestOptions = {},
): Promise<ArxivLicense> {
    const { status, body } = await getText(licenseRecordUrl(arxivId), options);
    if (status !== 200) return "none";
    return licenseFromUrl(parseLicenseRecord(body));
}
