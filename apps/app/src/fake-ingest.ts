import type { IngestService } from "@readaloud/core/ingest";
import { notBuilt } from "./not-built.ts";

export const fakeIngest: IngestService = {
    start: notBuilt,
    get: notBuilt,
    list: notBuilt,
    cancel: notBuilt,
    retry: notBuilt,
    watch: () => () => {},
};
