/**
 * Bundled fonts by PostScript name, embedded at build time by the `expo-font` plugin from
 * `assets/fonts/`. Static instances of the OFL variable fonts, so small capitals (`smcp`, `c2sc`)
 * and tabular figures still work.
 */
export const FONT = {
    serif: "EBGaramond-Regular",
    serifMedium: "EBGaramond-Medium",
    serifSemiBold: "EBGaramond-SemiBold",
    serifItalic: "EBGaramond-Italic",
    serifMediumItalic: "EBGaramond-MediumItalic",
    sans: "PublicSans-Regular",
    sansMedium: "PublicSans-Medium",
    sansSemiBold: "PublicSans-SemiBold",
    atkinson: "AtkinsonHyperlegibleNext-Regular",
    atkinsonSemiBold: "AtkinsonHyperlegibleNext-SemiBold",
    atkinsonItalic: "AtkinsonHyperlegibleNext-Italic",
    lexend: "Lexend-Regular",
    lexendMedium: "Lexend-Medium",
    mono: "Menlo",
} as const;

/**
 * Italic faces share a family name with their upright face, and React Native picks the face from
 * the family plus `fontStyle`, so an italic needs both or it renders upright.
 */
export const SERIF_ITALIC = { fontFamily: FONT.serifItalic, fontStyle: "italic" } as const;

/** Every bundled file, for the `expo-font` plugin in `app.config.ts`. */
export const FONT_FILES = [
    "EBGaramond-Regular",
    "EBGaramond-Medium",
    "EBGaramond-SemiBold",
    "EBGaramond-Italic",
    "EBGaramond-MediumItalic",
    "PublicSans-Regular",
    "PublicSans-Medium",
    "PublicSans-SemiBold",
    "AtkinsonHyperlegibleNext-Regular",
    "AtkinsonHyperlegibleNext-SemiBold",
    "AtkinsonHyperlegibleNext-Italic",
    "Lexend-Regular",
    "Lexend-Medium",
].map((name) => `./assets/fonts/${name}.ttf`);
