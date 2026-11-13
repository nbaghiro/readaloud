/**
 * Journal's colour tokens, from `.docs/design-system.md`. One accent marks what's active;
 * everything else is ink and rules. In dark, solid controls use `fill` and text uses `accent`.
 */

export type Palette = {
    bg: string;
    surface: string;
    sunk: string;
    raised: string;
    ink: string;
    ink2: string;
    ink3: string;
    rule: string;
    line: string;
    line2: string;
    accent: string;
    accentHi: string;
    fill: string;
    fillHi: string;
    onAccent: string;
    wash: string;
    skip: string;
    scrim: string;
};

export const LIGHT: Palette = {
    bg: "#ffffff",
    surface: "#ffffff",
    sunk: "#f1f2f4",
    raised: "#ffffff",
    ink: "#16181d",
    ink2: "#474b55",
    ink3: "#6a6e78",
    rule: "#16181d",
    line: "#e1e3e8",
    line2: "#c9ccd3",
    accent: "#1f3d6b",
    accentHi: "#17305a",
    fill: "#1f3d6b",
    fillHi: "#17305a",
    onAccent: "#ffffff",
    wash: "#e6ecf5",
    skip: "#7d818a",
    scrim: "rgba(20, 20, 24, 0.3)",
};

export const DARK: Palette = {
    bg: "#111317",
    surface: "#171a1f",
    sunk: "#0c0e11",
    raised: "#1b1e24",
    ink: "#e4e6ea",
    ink2: "#a8adb6",
    ink3: "#868b95",
    rule: "#e4e6ea",
    line: "#2a2d33",
    line2: "#3a3e46",
    accent: "#9fb8e3",
    accentHi: "#b7cbec",
    fill: "#3a62a8",
    fillHi: "#4670b8",
    onAccent: "#ffffff",
    wash: "#1f2a3b",
    skip: "#6b7079",
    scrim: "rgba(0, 0, 0, 0.5)",
};
