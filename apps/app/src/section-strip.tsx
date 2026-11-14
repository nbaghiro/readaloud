import { countOf } from "@readaloud/core/number-words";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

export type StripCell = {
    id: string;
    /** "Abs", "1", "A". */
    short: string;
    /** "Empirical Evaluation", for VoiceOver. */
    title: string;
    state: "done" | "current" | "todo" | "off";
};

/**
 * One cell per section: done and current cells in ink blue, skipped cells hatched, with the
 * section numbers under them and the current one marked.
 */
export function SectionStrip({
    cells,
    playing,
}: {
    cells: readonly StripCell[];
    playing: boolean;
}) {
    const palette = usePalette();
    return (
        <View accessible accessibilityLabel={stripLabel(cells, playing)}>
            <View style={styles.row}>
                {cells.map((cell) =>
                    cell.state === "off" ? (
                        <Hatched key={cell.id} color={palette.line} />
                    ) : (
                        <View
                            key={cell.id}
                            style={[
                                styles.cell,
                                {
                                    backgroundColor:
                                        cell.state === "todo" ? palette.line : palette.accent,
                                },
                            ]}
                        />
                    ),
                )}
            </View>
            <View style={[styles.row, styles.labels]}>
                {cells.map((cell) => {
                    const on = cell.state === "current";
                    return (
                        <Text
                            key={cell.id}
                            numberOfLines={1}
                            maxFontSizeMultiplier={1}
                            style={[
                                styles.label,
                                on && styles.labelOn,
                                { color: on ? palette.accent : palette.ink3 },
                            ]}
                        >
                            {cell.short}
                        </Text>
                    );
                })}
            </View>
        </View>
    );
}

/** "Sections: 4 of 13, Empirical Evaluation, playing; 1 section skipped". */
function stripLabel(cells: readonly StripCell[], playing: boolean): string {
    const on = cells.filter((cell) => cell.state !== "off");
    const index = on.findIndex((cell) => cell.state === "current");
    const current = on[index];
    const skipped = cells.length - on.length;
    const parts = [
        current === undefined
            ? `Sections: ${countOf(on.length, "section")}`
            : `Sections: ${index + 1} of ${on.length}, ${current.title}, ${playing ? "playing" : "paused"}`,
    ];
    if (skipped > 0) parts.push(`${countOf(skipped, "section")} skipped`);
    return parts.join("; ");
}

function Hatched({ color }: { color: string }) {
    const [width, setWidth] = useState(0);
    const dashes = Math.ceil(width / 6);
    return (
        <View style={styles.cell} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
            <Svg width={width} height={3}>
                {Array.from({ length: dashes }, (_, i) => (
                    <Rect key={i} x={i * 6} y={0} width={3} height={3} fill={color} />
                ))}
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: "row", gap: 3 },
    cell: { flex: 1, height: 3 },
    labels: { marginTop: 4 },
    label: { flex: 1, fontFamily: FONT.sans, fontSize: 10.5 },
    labelOn: { fontFamily: FONT.sansSemiBold },
});
