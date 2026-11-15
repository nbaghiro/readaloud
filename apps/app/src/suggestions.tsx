import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./button.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { SuggestionList } from "./suggestion-list.tsx";
import { SUGGESTIONS_LIMIT } from "./suggestions-feed.ts";
import { Toast, useToast } from "./toast.tsx";
import { TopBar } from "./top-bar.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/** Every suggestion, each with the reason it was picked. Opened from Home's "All suggestions". */
export function Suggestions() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const toast = useToast();
    return (
        <View style={[styles.flex, { backgroundColor: palette.bg, paddingTop: insets.top }]}>
            <TopBar left={<IconButton icon="chevL" label="Back" onPress={() => router.back()} />} />
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
                <Display>Suggestions</Display>
                <Text style={[styles.intro, { color: palette.ink2 }]}>
                    Well-known papers picked from the fields in your library, what you've listened
                    to and the kinds of reading you chose when you started. Dismiss any you don't
                    want, and they won't come back.
                </Text>
                <View style={[styles.list, { borderTopColor: palette.rule }]}>
                    <SuggestionList limit={SUGGESTIONS_LIMIT} toast={toast} showReason />
                </View>
                <Pressable
                    accessibilityRole="link"
                    hitSlop={8}
                    onPress={() => router.navigate("/discover")}
                    style={styles.more}
                >
                    <Text style={[styles.moreText, { color: palette.accent }]}>
                        New papers from arXiv are in Discover
                    </Text>
                </Pressable>
            </ScrollView>
            <Toast state={toast} bottom={insets.bottom + 24} />
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    intro: { ...SERIF_ITALIC, fontSize: 15, lineHeight: 21, marginHorizontal: 22, marginTop: 6 },
    list: { marginHorizontal: 22, marginTop: 16, borderTopWidth: 1 },
    more: { marginHorizontal: 22, marginTop: 16 },
    moreText: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
});
