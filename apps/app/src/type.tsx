import type { ReactNode } from "react";
import {
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type TextStyle,
    type ViewStyle,
} from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { DoubleRule } from "./rules.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * Journal's type roles from `.docs/design-system.md`. All small capitals are set by lower-casing
 * the text and turning on `smcp`, since React Native has no `c2sc`.
 */

type TextProps = {
    children: ReactNode;
    style?: StyleProp<TextStyle>;
    numberOfLines?: number;
    testID?: string;
};

/**
 * How far chrome (mastheads, the tab bar, the mini player, the reader dock) grows with the text
 * size setting. Body text, list rows and the reading page scale fully.
 */
export const CHROME_SCALE = 1.3;

function lower(children: ReactNode): ReactNode {
    return typeof children === "string" ? children.toLowerCase() : children;
}

/** All small capitals in EB Garamond, tracked at 6% of the size by default. */
export function SmallCaps({
    children,
    size = 13,
    weight = "medium",
    color,
    tracking = 0.06,
    style,
    numberOfLines,
    ellipsizeMode,
    maxFontSizeMultiplier,
    testID,
}: TextProps & {
    ellipsizeMode?: "head" | "middle" | "tail";
    maxFontSizeMultiplier?: number;
    size?: number;
    weight?: "regular" | "medium" | "semibold";
    color?: string;
    tracking?: number;
}) {
    const palette = usePalette();
    const family =
        weight === "semibold"
            ? FONT.serifSemiBold
            : weight === "medium"
              ? FONT.serifMedium
              : FONT.serif;
    return (
        <Text
            testID={testID}
            numberOfLines={numberOfLines}
            {...(ellipsizeMode !== undefined ? { ellipsizeMode } : {})}
            {...(maxFontSizeMultiplier !== undefined ? { maxFontSizeMultiplier } : {})}
            style={[
                {
                    fontFamily: family,
                    fontSize: size,
                    letterSpacing: size * tracking,
                    color: color ?? palette.ink,
                    fontVariant: ["small-caps"],
                },
                style,
            ]}
        >
            {lower(children)}
        </Text>
    );
}

/** The masthead on top-level screens: a centred title, two small-capital notes, a double rule. */
export function Masthead({
    title,
    left,
    right,
    style,
}: {
    title: string;
    left: string;
    right: string;
    style?: StyleProp<ViewStyle>;
}) {
    const palette = usePalette();
    return (
        <View style={[styles.mast, style]}>
            <Text
                style={[styles.mastTitle, { color: palette.ink }]}
                accessibilityRole="header"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={CHROME_SCALE}
            >
                {title}
            </Text>
            <View style={styles.mastNotes}>
                <SmallCaps size={12.5} color={palette.ink2} maxFontSizeMultiplier={CHROME_SCALE}>
                    {left}
                </SmallCaps>
                <SmallCaps size={12.5} color={palette.ink2} maxFontSizeMultiplier={CHROME_SCALE}>
                    {right}
                </SmallCaps>
            </View>
            <DoubleRule style={styles.double} />
        </View>
    );
}

/** Screen titles: "Discover", "Settings", "Choose what to hear". */
export function Display({ children, style, numberOfLines }: TextProps) {
    const palette = usePalette();
    return (
        <Text
            accessibilityRole="header"
            numberOfLines={numberOfLines}
            style={[styles.display, { color: palette.ink }, style]}
        >
            {children}
        </Text>
    );
}

/** Section labels and key-value labels: 13 pt small capitals in `ink3`. */
export function Label({ children, style, color }: TextProps & { color?: string }) {
    const palette = usePalette();
    return (
        <SmallCaps
            size={13}
            tracking={0.07}
            color={color ?? palette.ink3}
            style={style}
            maxFontSizeMultiplier={CHROME_SCALE}
        >
            {children}
        </SmallCaps>
    );
}

/** Authors and notes in EB Garamond italic. */
export function Byline({
    children,
    style,
    size = 13.5,
    color,
    numberOfLines,
}: TextProps & { size?: number; color?: string }) {
    const palette = usePalette();
    return (
        <Text
            numberOfLines={numberOfLines}
            style={[{ ...SERIF_ITALIC, fontSize: size, color: color ?? palette.ink3 }, style]}
        >
            {children}
        </Text>
    );
}

/** Right-aligned figures: minutes, counts, times. Public Sans with tabular figures. */
export function Folio({ children, style, color }: TextProps & { color?: string }) {
    const palette = usePalette();
    return <Text style={[styles.folio, { color: color ?? palette.ink2 }, style]}>{children}</Text>;
}

/** A figure caption, "Fig. 2 |" in semibold. */
export function Caption({ label, children, style }: TextProps & { label?: string }) {
    const palette = usePalette();
    return (
        <Text style={[styles.caption, { color: palette.ink2 }, style]}>
            {label === undefined ? null : (
                <Text style={[styles.captionLabel, { color: palette.ink }]}>{label} </Text>
            )}
            {children}
        </Text>
    );
}

const styles = StyleSheet.create({
    mast: { marginTop: 4, marginHorizontal: 22, alignItems: "stretch" },
    mastTitle: {
        fontFamily: FONT.serifMedium,
        fontSize: 30,
        lineHeight: 34,
        textAlign: "center",
    },
    // The notes stack when they don't fit side by side.
    mastNotes: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        columnGap: 12,
        marginTop: 4,
    },
    double: { marginTop: 8 },
    display: {
        fontFamily: FONT.serifMedium,
        fontSize: 30,
        lineHeight: 33,
        letterSpacing: -0.3,
        marginTop: 4,
        marginHorizontal: 22,
        marginBottom: 6,
    },
    folio: { fontFamily: FONT.sansMedium, fontSize: 13, fontVariant: ["tabular-nums"] },
    caption: { fontFamily: FONT.sans, fontSize: 13, lineHeight: 19 },
    captionLabel: { fontFamily: FONT.sansSemiBold },
});
