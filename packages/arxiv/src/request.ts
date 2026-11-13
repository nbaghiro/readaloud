import { ServiceError } from "@readaloud/core/service-error";

/**
 * Requests to arXiv. The fetch function is passed in, so the demo build can cache and pace its
 * downloads while the phone uses the global fetch. Failures become `ServiceError`s written for the
 * person using the app.
 */

/** An abort signal, typed structurally since this package has no DOM types. */
export type Signal = { readonly aborted: boolean };

export type Fetcher = (
    url: string,
    init?: { headers?: Record<string, string>; signal?: Signal },
) => Promise<{ status: number; text(): Promise<string> }>;

export type RequestOptions = {
    fetch?: Fetcher;
    /** arXiv asks automated clients to name themselves. */
    userAgent?: string;
    signal?: Signal;
};

export const NETWORK_MESSAGE =
    "The paper couldn't be downloaded. Check your connection and try again.";

/** The body and status of a GET. Rejects with `network` when there's no response at all. */
export async function getText(
    url: string,
    options: RequestOptions = {},
): Promise<{ status: number; body: string }> {
    const global = globalThis as unknown as { fetch: Fetcher };
    const fetcher: Fetcher = options.fetch ?? ((input, init) => global.fetch(input, init));
    const headers: Record<string, string> = {};
    if (options.userAgent !== undefined) headers["User-Agent"] = options.userAgent;
    let response: Awaited<ReturnType<Fetcher>>;
    try {
        response = await fetcher(
            url,
            options.signal === undefined ? { headers } : { headers, signal: options.signal },
        );
    } catch (error) {
        if (error instanceof ServiceError) throw error;
        if (error instanceof Error && error.name === "AbortError") {
            throw new ServiceError("cancelled", "The download was cancelled.");
        }
        throw new ServiceError("network", NETWORK_MESSAGE);
    }
    if (response.status === 429 || response.status === 503) {
        throw new ServiceError("rate_limited", "arXiv is busy right now. Try again in a minute.", {
            retryAfter: 60,
        });
    }
    if (response.status >= 500) throw new ServiceError("network", NETWORK_MESSAGE);
    try {
        return { status: response.status, body: await response.text() };
    } catch {
        throw new ServiceError("network", NETWORK_MESSAGE);
    }
}
