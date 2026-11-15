import type { FirstPaper } from "@readaloud/core/first-papers";
import * as Clipboard from "expo-clipboard";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { Radio } from "./radio.tsx";
import { CHROME_SCALE, SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * Onboarding's last step: well-known papers from the chosen fields, one chosen, or an arXiv link
 * or id typed or pasted below them. Typing a link chooses it instead of the list.
 */
export function FirstPaperList({
    papers,
    picked,
    onPick,
    link,
    onLink,
    onSubmit,
    sampleId,
}: {
    papers: readonly FirstPaper[];
    /** The chosen paper's arXiv id, or null when the link is chosen. */
    picked: string | null;
    onPick: (arxivId: string) => void;
    link: string;
    onLink: (text: string) => void;
    /** Return on the keyboard, which adds the link. */
    onSubmit: () => void;
    sampleId: string;
}) {
    const palette = usePalette();
    const paste = () => {
        Clipboard.getStringAsync()
            .then((text) => {
                if (text.trim() !== "") onLink(text.trim());
            })
            .catch(() => undefined);
    };
    return (
        <View>
            <View style={[styles.list, { borderTopColor: palette.rule }]}>
                {papers.map((paper) => {
                    const on = picked === paper.arxivId;
                    return (
                        <Pressable
                            key={paper.arxivId}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            onPress={() => onPick(paper.arxivId)}
                            style={({ pressed }) => [
                                styles.row,
                                { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
                            ]}
                        >
                            <View style={styles.radio}>
                                <Radio on={on} />
                            </View>
                            <View style={styles.text}>
                                <Text
                                    numberOfLines={2}
                                    style={[styles.title, { color: palette.ink }]}
                                >
                                    {paper.title}
                                </Text>
                                <Text style={[styles.byline, { color: palette.ink3 }]}>
                                    {paper.byline} · {paper.year}
                                </Text>
                                {paper.arxivId === sampleId ? (
                                    <Text style={[styles.note, { color: palette.accent }]}>
                                        Carries on from the page you heard
                                    </Text>
                                ) : null}
                            </View>
                        </Pressable>
                    );
                })}
            </View>

            <View style={styles.or}>
                <View style={[styles.orLine, { borderTopColor: palette.line }]} />
                <SmallCaps size={13} color={palette.ink3}>
                    or add your own
                </SmallCaps>
                <View style={[styles.orLine, { borderTopColor: palette.line }]} />
            </View>
            <View
                style={[
                    styles.field,
                    { backgroundColor: palette.sunk },
                    picked === null && link !== "" && { borderColor: palette.accent },
                ]}
            >
                <Icon name="link" color={palette.ink3} size={ICON_SIZE.small} />
                <TextInput
                    value={link}
                    onChangeText={onLink}
                    placeholder="arXiv link or id, such as 2312.00752"
                    placeholderTextColor={palette.ink3}
                    selectionColor={palette.accent}
                    accessibilityLabel="arXiv link or id"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="go"
                    onSubmitEditing={onSubmit}
                    style={[styles.input, { color: palette.ink }]}
                />
                <Pressable accessibilityRole="button" hitSlop={8} onPress={paste}>
                    <Text
                        maxFontSizeMultiplier={CHROME_SCALE}
                        style={[styles.paste, { color: palette.accent }]}
                    >
                        Paste
                    </Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    list: { marginTop: 14, marginHorizontal: 22, borderTopWidth: 1 },
    row: { flexDirection: "row", gap: 8, paddingVertical: 10, borderBottomWidth: 1 },
    radio: { width: 26, paddingTop: 2 },
    text: { flex: 1, minWidth: 0 },
    title: { fontFamily: FONT.serifMedium, fontSize: 16.5, lineHeight: 20 },
    byline: { ...SERIF_ITALIC, fontSize: 13.5, marginTop: 1 },
    note: { fontFamily: FONT.sansMedium, fontSize: 12, marginTop: 1 },
    or: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginTop: 14,
        marginHorizontal: 22,
    },
    orLine: { flex: 1, borderTopWidth: 1 },
    field: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 46,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: "transparent",
        paddingHorizontal: 12,
        marginTop: 10,
        marginHorizontal: 22,
    },
    input: { flex: 1, fontFamily: FONT.sans, fontSize: 14.5, paddingVertical: 10 },
    paste: { fontFamily: FONT.sansSemiBold, fontSize: 14 },
});
