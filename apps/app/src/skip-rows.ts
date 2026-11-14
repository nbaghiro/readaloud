import type { SkipSettings } from "@readaloud/core/library-sync";

/** The five skip switches, as onboarding, Settings and "Choose what to hear" list them. */
export const SKIP_ROWS: readonly { key: keyof SkipSettings; title: string; note: string }[] = [
    { key: "citations", title: "Inline citations", note: "Such as [Arora & Lin, 2023] or [14]" },
    { key: "footnotes", title: "Footnotes", note: "Markers and the notes themselves" },
    { key: "references", title: "Reference list", note: "The bibliography at the end" },
    {
        key: "captions",
        title: "Figure and table captions",
        note: "Turn off to hear them after the paragraph",
    },
    { key: "headers", title: "Page headers and numbers", note: "Running titles, journal names" },
];
