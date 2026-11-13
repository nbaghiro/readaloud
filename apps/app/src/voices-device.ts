import type { VoicesService } from "@readaloud/core/voices";
import { notBuilt } from "./not-built.ts";

export const deviceVoices: VoicesService = {
    list: notBuilt,
    sample: notBuilt,
};
