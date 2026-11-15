import type { Suggestion, SuggestionService } from "@readaloud/core/suggestions";
import { request } from "./api.ts";

/** Suggestions through the API, which ranks them and keeps what was dismissed or added. */
export const httpSuggestions: SuggestionService = {
    list: async (limit) =>
        (await request<{ suggestions: Suggestion[] }>("GET", `/v1/suggestions?limit=${limit}`))
            .suggestions,
    dismiss: async (id) => {
        await request("POST", `/v1/suggestions/${encodeURIComponent(id)}/dismiss`);
    },
    added: async (id) => {
        await request("POST", `/v1/suggestions/${encodeURIComponent(id)}/add`);
    },
};
