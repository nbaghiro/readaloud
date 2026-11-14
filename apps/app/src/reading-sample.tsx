import type { ReadingSettings } from "@readaloud/core/library-sync";
import { StyleSheet, Text } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { readingFamily, readingLineHeight } from "./reading-fonts.ts";
import { usePalette } from "./use-palette.ts";

type SampleSettings = Pick<ReadingSettings, "font" | "sizeDelta" | "lineSpacing" | "highlight">;

/**
 * Two sentences from the design's sample paper, drawn as the reader draws them: the sentence being
 * read on a wash with an ink-blue underline, the spoken word in ink blue, and a skipped citation
 * small and struck through. Welcome shows it, and Settings previews the reading font with it.
 */
export function ReadingSample({ settings, size }: { settings: SampleSettings; size: number }) {
    const palette = usePalette();
    const family = readingFamily(settings.font);
    const lineHeight = readingLineHeight(settings, size);
    const marked = settings.highlight !== "off";
    const word = settings.highlight === "word";
    const math = (letter: string) => <Text style={SERIF_ITALIC}>{letter}</Text>;
    return (
        <Text
            accessibilityLabel="Each query attends only to the blocks a router selects. Given queries Q and keys K, the router keeps the top k blocks."
            style={[styles.text, { fontFamily: family, fontSize: size, lineHeight }]}
        >
            <Text style={{ color: palette.ink }}>
                Each query attends only to the blocks a router selects.{" "}
            </Text>
            <Text
                style={[
                    { color: palette.ink },
                    marked && {
                        backgroundColor: palette.wash,
                        textDecorationLine: "underline",
                        textDecorationColor: palette.accent,
                    },
                ]}
            >
                Given queries {math("Q")} and keys {math("K")}, the router{" "}
                <Text style={word ? { color: palette.accent } : null}>keeps</Text> the top{" "}
                {math("k")} blocks
            </Text>
            <Text
                style={[
                    styles.citation,
                    { color: palette.skip, fontSize: Math.round(size * 0.58) },
                ]}
            >
                [Arora & Lin, 2023]
            </Text>
            <Text style={{ color: palette.ink }}>.</Text>
        </Text>
    );
}

const styles = StyleSheet.create({
    text: { textAlign: "justify" },
    citation: { fontFamily: FONT.sansMedium, textDecorationLine: "line-through" },
});
