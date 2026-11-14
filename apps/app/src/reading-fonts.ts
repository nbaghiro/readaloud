import type { ReadingSettings } from "@readaloud/core/library-sync";
import type { TextStyle } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";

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

/** The reading font's faces. OpenDyslexic isn't bundled yet, so it reads in EB Garamond. */
export function readingFaces(font: ReadingSettings["font"]): {
    regular: TextStyle;
    italic: TextStyle;
    bold: TextStyle;
} {
    switch (font) {
        case "publicSans":
            return {
                regular: { fontFamily: FONT.sans },
                italic: { fontFamily: FONT.sans, fontStyle: "italic" },
                bold: { fontFamily: FONT.sansSemiBold },
            };
        case "atkinson":
            return {
                regular: { fontFamily: FONT.atkinson },
                italic: { fontFamily: FONT.atkinsonItalic, fontStyle: "italic" },
                bold: { fontFamily: FONT.atkinsonSemiBold },
            };
        case "lexend":
            return {
                regular: { fontFamily: FONT.lexend },
                italic: { fontFamily: FONT.lexend, fontStyle: "italic" },
                bold: { fontFamily: FONT.lexendMedium },
            };
        default:
            return {
                regular: { fontFamily: FONT.serif },
                italic: SERIF_ITALIC,
                bold: { fontFamily: FONT.serifSemiBold },
            };
    }
}

export function readingSize(settings: Pick<ReadingSettings, "sizeDelta">): number {
    return BASE_SIZE + settings.sizeDelta;
}

export function readingLineHeight(
    settings: Pick<ReadingSettings, "sizeDelta" | "lineSpacing">,
    size: number = readingSize(settings),
): number {
    return Math.round(size * LINE_SPACING[settings.lineSpacing] * 10) / 10;
}
