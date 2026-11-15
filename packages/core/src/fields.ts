/**
 * The fields onboarding asks about, each with the arXiv categories it stands for. Discover lists
 * new papers from them, and onboarding offers a first paper from them. A code without a dot that
 * names a whole arXiv archive ("math", "physics") covers every category in it.
 */

export type Field = {
    id: string;
    name: string;
    /** arXiv categories or archives, as shown under the name and used for Discover. */
    categories: readonly string[];
};

export const FIELDS: readonly Field[] = [
    { id: "machine-learning", name: "Machine learning", categories: ["cs.LG", "stat.ML"] },
    { id: "language", name: "Language", categories: ["cs.CL"] },
    { id: "vision", name: "Computer vision", categories: ["cs.CV"] },
    { id: "systems", name: "Systems", categories: ["cs.DC", "cs.OS"] },
    { id: "theory", name: "Theory", categories: ["cs.DS", "cs.CC"] },
    { id: "mathematics", name: "Mathematics", categories: ["math"] },
    { id: "physics", name: "Physics", categories: ["physics", "hep-th"] },
    { id: "quantum", name: "Quantum", categories: ["quant-ph"] },
    { id: "neuroscience", name: "Neuroscience", categories: ["q-bio.NC"] },
    { id: "economics", name: "Economics", categories: ["econ.EM"] },
];

/** The chosen fields that still exist, in the order `FIELDS` lists them. */
export function knownFields(ids: readonly string[]): Field[] {
    return FIELDS.filter((field) => ids.includes(field.id));
}

/** The arXiv categories of the chosen fields, without repeats. */
export function fieldCategories(ids: readonly string[]): string[] {
    return [...new Set(knownFields(ids).flatMap((field) => field.categories))];
}

/** "machine learning and systems", for a sentence about the chosen fields. */
export function fieldsPhrase(ids: readonly string[]): string {
    const names = knownFields(ids).map((field) => field.name.toLowerCase());
    if (names.length <= 1) return names[0] ?? "";
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
