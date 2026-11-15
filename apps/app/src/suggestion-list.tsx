import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useArxivAdd } from "./arxiv-add.ts";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { SuggestionRow } from "./suggestion-row.tsx";
import { noteAdded, useSuggestions } from "./suggestions-feed.ts";
import type { ToastState } from "./toast.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * The first `limit` suggestions as rows, with the loading, offline and nothing-left states. Adding
 * one runs an arXiv ingest in place; dismissing one takes it out of the list for good.
 */
export function SuggestionList({
    limit,
    toast,
    showReason = false,
}: {
    limit: number;
    toast: ToastState;
    showReason?: boolean;
}) {
    const palette = usePalette();
    const feed = useSuggestions();
    const adding = useArxivAdd(toast, noteAdded);
    const rows = feed.suggestions.slice(0, limit);

    if (feed.status === "loading" && rows.length === 0) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator color={palette.ink3} />
                <Text style={[styles.note, { color: palette.ink3 }]}>Loading suggestions</Text>
            </View>
        );
    }
    if (feed.status === "error" && rows.length === 0) {
        return (
            <View>
                <Text style={[styles.note, { color: palette.ink3 }]}>{feed.message}</Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={feed.retry}>
                    <Text style={[styles.retry, { color: palette.accent }]}>Try again</Text>
                </Pressable>
            </View>
        );
    }
    if (rows.length === 0) {
        return (
            <Text style={[styles.note, { color: palette.ink3 }]}>
                That's every suggestion for now. Discover has new papers from arXiv.
            </Text>
        );
    }
    return (
        <View>
            {rows.map((suggestion, i) => (
                <SuggestionRow
                    key={suggestion.id}
                    number={i + 1}
                    suggestion={suggestion}
                    state={adding.state(suggestion.arxivId)}
                    showReason={showReason}
                    onAdd={() => {
                        adding.add(suggestion.arxivId).catch(() => undefined);
                    }}
                    onDismiss={() => {
                        feed.dismiss(suggestion.id).then(
                            (problem) => toast.show(problem ?? "It won't be suggested again."),
                            () => undefined,
                        );
                    }}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    loading: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
    note: { ...SERIF_ITALIC, fontSize: 15, paddingVertical: 10 },
    retry: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
});
