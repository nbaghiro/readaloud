import type { AlgorithmLine, Span } from "@readaloud/core/document";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { MathText } from "./math-text.tsx";
import { SideScroll } from "./side-scroll.tsx";
import { usePalette } from "./use-palette.ts";

const LINE_SIZE = 14.5;
const DEPTH_INDENT = 16;

/**
 * An algorithm or code listing between heavier rules, with its title and an italic note that it's
 * announced in one sentence rather than read line by line. An algorithm's lines are set like the
 * paper's: keywords in bold, maths drawn, nested lines indented, and long lines wrapped. A code
 * listing keeps its own spacing in monospace and scrolls sideways.
 */
export function AlgorithmBlock({
    label,
    title,
    lines,
    layout,
    code,
    current,
    onPress,
    onLongPress,
}: {
    label: string;
    title: string;
    lines: readonly string[];
    layout: readonly AlgorithmLine[] | undefined;
    code: boolean;
    current: boolean;
    onPress: () => void;
    onLongPress: () => void;
}) {
    const palette = usePalette();
    return (
        <View>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label}. ${title}`}
                accessibilityHint="Plays from this announcement"
                onPress={onPress}
                onLongPress={onLongPress}
                style={[
                    styles.block,
                    { borderColor: palette.rule },
                    current && { backgroundColor: palette.wash },
                ]}
            >
                <Text
                    style={[styles.head, { color: palette.ink, borderBottomColor: palette.rule }]}
                >
                    <Text style={styles.label}>{label}</Text>
                    {title === "" ? "" : `  ${title}`}
                </Text>
                {code ? (
                    <SideScroll background={current ? palette.wash : palette.bg}>
                        <Text style={[styles.code, { color: palette.ink2 }]}>
                            {lines.join("\n")}
                        </Text>
                    </SideScroll>
                ) : layout !== undefined ? (
                    layout.map((line, i) => (
                        <Text
                            key={i}
                            style={[
                                styles.line,
                                { color: palette.ink2, paddingLeft: line.depth * DEPTH_INDENT },
                            ]}
                        >
                            {line.spans.map((span, j) => (
                                <LineSpan key={j} span={span} color={palette.ink} />
                            ))}
                        </Text>
                    ))
                ) : (
                    <Text style={[styles.code, { color: palette.ink2 }]}>{lines.join("\n")}</Text>
                )}
            </Pressable>
            <Text style={[styles.note, { color: palette.ink3 }]}>
                Announced in one sentence, not read line by line.
            </Text>
        </View>
    );
}

function LineSpan({ span, color }: { span: Span; color: string }) {
    switch (span.kind) {
        case "math":
            return <MathText tex={span.tex} size={LINE_SIZE} color={color} />;
        case "emphasis":
            return (
                <Text
                    style={
                        span.style === "bold"
                            ? { fontFamily: FONT.serifSemiBold, color }
                            : SERIF_ITALIC
                    }
                >
                    {span.text}
                </Text>
            );
        case "code":
            return <Text style={styles.inlineCode}>{span.text}</Text>;
        case "footnoteMark":
            return null;
        default:
            return span.text;
    }
}

const styles = StyleSheet.create({
    block: {
        borderTopWidth: 1.5,
        borderBottomWidth: 1.5,
        paddingBottom: 6,
        marginTop: 6,
        marginBottom: 4,
    },
    head: {
        fontFamily: FONT.serif,
        fontSize: 15,
        lineHeight: 21,
        borderBottomWidth: 1,
        paddingVertical: 3,
        marginBottom: 4,
    },
    label: { fontFamily: FONT.serifSemiBold },
    line: { fontFamily: FONT.serif, fontSize: LINE_SIZE, lineHeight: 21, paddingVertical: 1 },
    inlineCode: { fontFamily: FONT.mono, fontSize: 12 },
    code: { fontFamily: FONT.mono, fontSize: 12, lineHeight: 19.8 },
    note: { ...SERIF_ITALIC, fontSize: 13.5, marginBottom: 10 },
});
