import type { Suggestion } from "./suggestions.ts";

/**
 * Ranks suggestion candidates with a small scoring function, so every suggestion can say why it
 * was picked. The score adds two parts:
 *
 * - Category, 0 to 3. Each library paper counts 1, or 2 once listened to, or 3 once finished,
 *   towards its primary category and half that towards its other categories. A candidate's match
 *   is its best category by those counts (its own secondary categories at half), plus a quarter
 *   of what its other categories add, so a closer fit wins a tie. Matches are scaled so the best
 *   candidate gets 3.
 * - Onboarding topics, 0 to 1: "Textbooks and lecture notes" adds 1 to overviews and "Technical
 *   articles" adds 0.5; "Specs and reports" adds 1 to technical reports. The other topics don't
 *   say anything about which papers to pick, so they add nothing.
 *
 * Papers are then picked best first. Each pick lowers the others matched through the same
 * category (or with the same primary category, when nothing matched) by `REPEAT_PENALTY`, so one
 * field doesn't fill the list. Ties keep the catalogue's order, which is how an empty library with
 * no telling topics is ranked. Papers in the library, dismissed or already added from a
 * suggestion are never picked.
 */

export type CandidateKind = "paper" | "overview" | "report";

export type Candidate = Omit<Suggestion, "id" | "reason"> & { kind: CandidateKind };

export type LibrarySignal = {
    arxivId: string | null;
    /** Primary first. */
    categories: readonly string[];
    listened: boolean;
    finished: boolean;
};

export type SuggestionSignals = {
    /** The onboarding topics from settings: "papers", "text", "articles", "news", "work", "books". */
    topics: readonly string[];
    library: readonly LibrarySignal[];
    dismissed: readonly string[];
    added: readonly string[];
};

export const MAX_CATEGORY_SCORE = 3;
export const REPEAT_PENALTY = 1;
const OTHER_CATEGORIES_SHARE = 0.25;

const TOPIC_BOOSTS: Record<string, Partial<Record<CandidateKind, number>>> = {
    text: { overview: 1 },
    articles: { overview: 0.5 },
    work: { report: 1 },
};

/** "2106.09685v2" and "2106.09685" are the same paper. */
export function withoutVersion(arxivId: string): string {
    return arxivId.replace(/v\d+$/, "");
}

function paperWeight(paper: LibrarySignal): number {
    if (paper.finished) return 3;
    if (paper.listened) return 2;
    return 1;
}

/** How strongly the library leans towards each category. */
export function categoryAffinity(library: readonly LibrarySignal[]): Map<string, number> {
    const affinity = new Map<string, number>();
    for (const paper of library) {
        const weight = paperWeight(paper);
        paper.categories.forEach((category, i) => {
            const share = i === 0 ? weight : weight / 2;
            affinity.set(category, (affinity.get(category) ?? 0) + share);
        });
    }
    return affinity;
}

type Scored = {
    candidate: Candidate;
    /** The category the match came through, or null when the library has none of its own. */
    category: string | null;
    match: number;
    categoryScore: number;
    topicScore: number;
};

function score(
    candidate: Candidate,
    affinity: ReadonlyMap<string, number>,
    topics: readonly string[],
): Scored {
    let category: string | null = null;
    let best = 0;
    let total = 0;
    candidate.categories.forEach((name, i) => {
        const value = (affinity.get(name) ?? 0) * (i === 0 ? 1 : 0.5);
        total += value;
        if (value > best) {
            best = value;
            category = name;
        }
    });
    const topicScore = Math.min(
        1,
        topics.reduce((sum, topic) => sum + (TOPIC_BOOSTS[topic]?.[candidate.kind] ?? 0), 0),
    );
    const match = best + OTHER_CATEGORIES_SHARE * (total - best);
    return { candidate, category, match, categoryScore: 0, topicScore };
}

function reasonFor(scored: Scored, library: readonly LibrarySignal[]): string {
    const { candidate, category, categoryScore, topicScore } = scored;
    if (category !== null && categoryScore >= topicScore) {
        const papers = library.filter((paper) => paper.categories.includes(category));
        if (papers.some((paper) => paper.finished))
            return `${category}, like papers you've finished`;
        if (papers.some((paper) => paper.listened)) {
            return `${category}, like papers you're listening to`;
        }
        return `${category}, like papers in your library`;
    }
    if (topicScore > 0 && candidate.kind === "overview") return "An overview of its field";
    if (topicScore > 0 && candidate.kind === "report") return "A technical report";
    return `A well-known paper in ${candidate.categories[0] ?? "its field"}`;
}

export function rankSuggestions(
    candidates: readonly Candidate[],
    signals: SuggestionSignals,
    limit: number,
): Suggestion[] {
    const excluded = new Set(
        [
            ...signals.library.map((paper) => paper.arxivId).filter((id) => id !== null),
            ...signals.dismissed,
            ...signals.added,
        ].map(withoutVersion),
    );
    const affinity = categoryAffinity(signals.library);
    const pool = candidates
        .filter((candidate) => !excluded.has(withoutVersion(candidate.arxivId)))
        .map((candidate) => score(candidate, affinity, signals.topics));
    const strongest = Math.max(0, ...pool.map((entry) => entry.match));
    for (const entry of pool) {
        entry.categoryScore = strongest > 0 ? (MAX_CATEGORY_SCORE * entry.match) / strongest : 0;
    }

    const field = (entry: Scored) => entry.category ?? entry.candidate.categories[0] ?? "";
    const picked: Scored[] = [];
    const repeats = new Map<string, number>();
    while (picked.length < limit && pool.length > 0) {
        let bestIndex = 0;
        let bestValue = -Infinity;
        pool.forEach((entry, i) => {
            const value =
                entry.categoryScore +
                entry.topicScore -
                REPEAT_PENALTY * (repeats.get(field(entry)) ?? 0);
            if (value > bestValue) {
                bestValue = value;
                bestIndex = i;
            }
        });
        const [entry] = pool.splice(bestIndex, 1);
        if (entry === undefined) break;
        repeats.set(field(entry), (repeats.get(field(entry)) ?? 0) + 1);
        picked.push(entry);
    }

    return picked.map((entry) => {
        const { candidate } = entry;
        const arxivId = withoutVersion(candidate.arxivId);
        return {
            id: arxivId,
            arxivId,
            title: candidate.title,
            byline: candidate.byline,
            year: candidate.year,
            categories: candidate.categories,
            pageCount: candidate.pageCount,
            reason: reasonFor(entry, signals.library),
        };
    });
}
