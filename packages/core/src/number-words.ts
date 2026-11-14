const WORDS = [
    "none",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
];

/** Counts in mastheads, as the design writes them: words up to ten, figures after. */
export function numberWord(n: number): string {
    return WORDS[n] ?? String(n);
}

/** "four in progress", "one paper", "31 papers". */
export function countOf(n: number, one: string, many: string = `${one}s`): string {
    return `${numberWord(n)} ${n === 1 ? one : many}`;
}
