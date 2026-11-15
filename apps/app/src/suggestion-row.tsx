import type { Suggestion } from "@readaloud/core/suggestions";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { AddState } from "./arxiv-add.ts";
import { IconButton } from "./button.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { ICON_SIZE } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * A suggested paper, set like a row of the reading list: a number, the title, an italic byline
 * with the year, and the reason under it where there's room. Where the folio would be, a cross
 * dismisses it and a plus adds it.
 */
export function SuggestionRow({
    number,
    suggestion,
    state,
    showReason = false,
    onAdd,
    onDismiss,
}: {
    number: number;
    suggestion: Suggestion;
    state: AddState;
    showReason?: boolean;
    onAdd: () => void;
    onDismiss: () => void;
}) {
    const palette = usePalette();
    const { title, byline, year, reason } = suggestion;
    return (
        <View style={[styles.row, { borderBottomColor: palette.line }]}>
            <Text style={[styles.number, { color: palette.ink3 }]}>{number}.</Text>
            <View style={styles.text}>
                <Text numberOfLines={2} style={[styles.title, { color: palette.ink }]}>
                    {title}
                </Text>
                <Text numberOfLines={1} style={[styles.byline, { color: palette.ink3 }]}>
                    {byline} · {year}
                </Text>
                {showReason ? (
                    <Text numberOfLines={1} style={[styles.reason, { color: palette.ink3 }]}>
                        {reason}
                    </Text>
                ) : null}
            </View>
            <View style={styles.actions}>
                {state === "add" ? (
                    <IconButton
                        icon="x"
                        label={`Dismiss ${title}`}
                        color={palette.ink3}
                        size={16}
                        onPress={onDismiss}
                    />
                ) : null}
                {state === "adding" ? (
                    <View style={styles.spinner}>
                        <ActivityIndicator color={palette.accent} />
                    </View>
                ) : (
                    <IconButton
                        icon={state === "added" ? "check" : "plus"}
                        label={state === "added" ? `${title} is in your library` : `Add ${title}`}
                        color={palette.accent}
                        size={ICON_SIZE.small}
                        onPress={onAdd}
                    />
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        paddingVertical: 9,
        borderBottomWidth: 1,
    },
    number: { width: 22, fontFamily: FONT.serifMedium, fontSize: 13, lineHeight: 21 },
    text: { flex: 1, minWidth: 0 },
    title: { fontFamily: FONT.serifMedium, fontSize: 17, lineHeight: 21 },
    byline: { ...SERIF_ITALIC, fontSize: 13.5, lineHeight: 18, marginTop: 1 },
    reason: { fontFamily: FONT.sans, fontSize: 12, lineHeight: 17, marginTop: 1 },
    actions: { flexDirection: "row", alignItems: "center", marginTop: -4, marginRight: -10 },
    spinner: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
