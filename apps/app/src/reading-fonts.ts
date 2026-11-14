import type { ReadingSettings } from "@readaloud/core/library-sync";
import { FONT } from "./fonts.ts";

/** The reading fonts offered in Settings and the display sheet, with their bundled faces. */

export type ReadingFontId = ReadingSettings["font"];

export type ReadingFont = {
    id: ReadingFontId;
    name: string;
    note: string;
    /** Null when the font isn't bundled yet. */
    regular: string | null;
    italic: string | null;
};

export const READING_FONTS: readonly ReadingFont[] = [
    {
        id: "garamond",
        name: "EB Garamond",
        note: "Default. The journal face",
        regular: FONT.serif,
        italic: FONT.serifItalic,
    },
    {
        id: "publicSans",
        name: "Public Sans",
        note: "The interface face, for those who prefer a sans",
        regular: FONT.sans,
        italic: null,
    },
    {
        id: "atkinson",
        name: "Atkinson Hyperlegible",
        note: "Distinct letter shapes for low vision",
        regular: FONT.atkinson,
        italic: FONT.atkinsonItalic,
    },
    {
        id: "lexend",
        name: "Lexend",
        note: "Wide spacing, can help some readers",
        regular: FONT.lexend,
        italic: null,
    },
    {
        id: "openDyslexic",
        name: "OpenDyslexic",
        note: "Not available yet",
        regular: null,
        italic: null,
    },
];

export const BASE_SIZE = 18.5;
export const SIZE_RANGE = { min: -4, max: 8 } as const;

const LINE_SPACING: Record<ReadingSettings["lineSpacing"], number> = {
    tight: 1.35,
    normal: 1.5,
    loose: 1.7,
};

/** The family to draw reading text in, falling back to EB Garamond for an unbundled font. */
export function readingFamily(id: ReadingFontId): string {
    return READING_FONTS.find((font) => font.id === id)?.regular ?? FONT.serif;
}

export function readingSize(settings: Pick<ReadingSettings, "sizeDelta">): number {
    return BASE_SIZE + settings.sizeDelta;
}

export function readingLineHeight(
    settings: Pick<ReadingSettings, "sizeDelta" | "lineSpacing">,
    size: number = readingSize(settings),
): number {
    return Math.round(size * LINE_SPACING[settings.lineSpacing]);
}
