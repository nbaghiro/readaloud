import { Pressable, StyleSheet, Text, View } from "react-native";
import { IconButton, PlayButton } from "./button.tsx";
import { FONT } from "./fonts.ts";
import { ICON_SIZE } from "./icons.tsx";
import { CHROME_SCALE, SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * The ruled bar above the tab bar: "now reading · §2 Method · 0:42 left" in small capitals, the
 * title, previous sentence and a round play button. A view only; the caller supplies the state.
 */
export function MiniPlayer({
    section,
    left,
    title,
    playing,
    onOpen,
    onPrevious,
    onToggle,
}: {
    /** "§2 Method", or null; it's the part that gives way when the line is too long. */
    section: string | null;
    /** "0:42 left". */
    left: string;
    title: string;
    playing: boolean;
    onOpen: () => void;
    onPrevious: () => void;
    onToggle: () => void;
}) {
    const palette = usePalette();
    const meta = ["now reading", ...(section !== null ? [section] : []), left].join(" · ");
    const part = (text: string, grow: boolean) => (
        <SmallCaps
            size={12}
            color={palette.accent}
            numberOfLines={1}
            maxFontSizeMultiplier={CHROME_SCALE}
            style={grow ? styles.section : undefined}
        >
            {text}
        </SmallCaps>
    );
    return (
        <View style={[styles.bar, { borderTopColor: palette.rule, backgroundColor: palette.bg }]}>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${meta}`}
                accessibilityHint="Opens the reader"
                onPress={onOpen}
                style={styles.text}
            >
                <View style={styles.meta}>
                    {part("now reading · ", false)}
                    {section !== null ? part(section, true) : null}
                    {part(section !== null ? ` · ${left}` : left, false)}
                </View>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={CHROME_SCALE}
                    style={[styles.title, { color: palette.ink }]}
                >
                    {title}
                </Text>
            </Pressable>
            <IconButton
                icon="prev"
                label="Previous sentence"
                color={palette.ink2}
                size={ICON_SIZE.small}
                onPress={onPrevious}
            />
            <PlayButton playing={playing} onPress={onToggle} size={36} />
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingTop: 9,
        paddingBottom: 9,
        paddingLeft: 22,
        paddingRight: 14,
        borderTopWidth: 1,
    },
    text: { flex: 1, minWidth: 0 },
    meta: { flexDirection: "row" },
    section: { flexShrink: 1 },
    title: { fontFamily: FONT.serifMedium, fontSize: 16, lineHeight: 21 },
});
