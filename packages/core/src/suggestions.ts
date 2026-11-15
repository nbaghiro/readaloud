/**
 * Papers suggested on Home and on the Suggestions screen. The server picks them; today it ranks a
 * curated list with `rankSuggestions`, and a recommendation engine can replace that behind the
 * same interface. Adding a suggestion is an ordinary arXiv ingest; `added` only tells the server
 * where the paper came from.
 */

export type Suggestion = {
    /** The arXiv id without a version, which also identifies the suggestion. */
    id: string;
    arxivId: string;
    title: string;
    /** "Kingma and Welling", as library bylines are written. */
    byline: string;
    year: number;
    /** arXiv categories, primary first. */
    categories: string[];
    /** From the arXiv comment, when it gives one. */
    pageCount: number | null;
    /** Why it was picked, written for the person: "cs.LG, like papers you've finished". */
    reason: string;
};

export interface SuggestionService {
    /** The best `limit` suggestions, best first. Never a paper already in the library. */
    list(limit: number): Promise<Suggestion[]>;
    /** Stops suggesting it. */
    dismiss(id: string): Promise<void>;
    /** Records that the person added it from a suggestion; the ingest itself runs as usual. */
    added(id: string): Promise<void>;
}
