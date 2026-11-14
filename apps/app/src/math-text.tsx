import { texToRuns, type MathRun } from "@readaloud/core/tex-display";
import { useMemo } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";

/**
 * Inline maths set in EB Garamond: variables italic, everything else upright, and scripts Unicode
 * can't write set smaller. Nested inside a paragraph's `Text`, so it wraps with the line.
 */
export function MathText({
    tex,
    size,
    color,
    style,
}: {
    tex: string;
    size: number;
    color?: string;
    style?: StyleProp<TextStyle>;
}) {
    const runs = useMemo(() => texToRuns(tex), [tex]);
    return (
        <Text style={style}>
            {runs.map((run, index) => (
                <Text key={index} style={runStyle(run, size, color)}>
                    {run.text}
                </Text>
            ))}
        </Text>
    );
}

function runStyle(run: MathRun, size: number, color: string | undefined): TextStyle {
    const font = run.italic
        ? SERIF_ITALIC
        : { fontFamily: FONT.serif, fontStyle: "normal" as const };
    return {
        ...font,
        ...(color !== undefined ? { color } : {}),
        ...(run.script !== null ? { fontSize: Math.round(size * 0.68 * 10) / 10 } : {}),
    };
}
