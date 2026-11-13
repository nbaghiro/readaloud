import type { NarrationService } from "@readaloud/core/narration";
import { notBuilt } from "./not-built.ts";

export const deviceNarration: NarrationService = {
    cached: notBuilt,
    render: notBuilt,
    cancel: notBuilt,
    stats: notBuilt,
    clear: notBuilt,
};
