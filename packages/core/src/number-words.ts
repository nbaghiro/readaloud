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

/** "no papers", "one paper", "four papers", "31 papers". */
export function countOf(n: number, one: string, many: string = `${one}s`): string {
    if (n === 0) return `no ${many}`;
    return `${numberWord(n)} ${n === 1 ? one : many}`;
}
