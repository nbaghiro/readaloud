import { hyphenateSync } from "hyphen/en-us";

/**
 * The reading page's text with soft hyphens at English break points, so justified lines don't
 * open wide gaps. Only what's shown is hyphenated, never what's spoken. Soft hyphens aren't
 * whitespace, so word counts (and the word being read) stay the same.
 */

const MIN_WORD = 6;
const LIMIT = 4000;
const cache = new Map<string, string>();

export function hyphenate(text: string): string {
    const known = cache.get(text);
    if (known !== undefined) return known;
    const done = hyphenateSync(text, { minWordLength: MIN_WORD });
    if (cache.size >= LIMIT) cache.clear();
    cache.set(text, done);
    return done;
}
