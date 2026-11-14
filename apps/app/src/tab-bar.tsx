import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FONT } from "./fonts.ts";
import { Icon, type IconName } from "./icons.tsx";
import { usePalette } from "./use-palette.ts";

export type TabItem = { name: string; label: string; icon: IconName };

/**
 * Journal's tab bar: four tabs with the add button in the middle, under a 1 pt ink rule. Tabs
 * after the first half sit to the right of the add button.
 */
export function TabBar({
    tabs,
    current,
    onTab,
    onAdd,
}: {
    tabs: readonly TabItem[];
    current: string;
    onTab: (name: string) => void;
    onAdd: () => void;
}) {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const half = Math.ceil(tabs.length / 2);
    const tab = (item: TabItem) => {
        const on = item.name === current;
        const color = on ? palette.accent : palette.ink3;
        return (
            <Pressable
                key={item.name}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={item.label}
                onPress={() => onTab(item.name)}
                style={styles.tab}
            >
                <Icon name={item.icon} color={color} />
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    style={[styles.label, { color }]}
                >
                    {item.label}
                </Text>
            </Pressable>
        );
    };
    return (
        <View
            accessibilityRole="tablist"
            style={[
                styles.bar,
                {
                    borderTopColor: palette.rule,
                    backgroundColor: palette.bg,
                    paddingBottom: Math.max(insets.bottom, 8),
                },
            ]}
        >
            {tabs.slice(0, half).map(tab)}
            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add"
                onPress={onAdd}
                style={styles.tab}
            >
                {({ pressed }) => (
                    <View
                        style={[
                            styles.add,
                            { backgroundColor: pressed ? palette.fillHi : palette.fill },
                        ]}
                    >
                        <Icon name="plus" color={palette.onAccent} />
                    </View>
                )}
            </Pressable>
            {tabs.slice(half).map(tab)}
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-around",
        paddingTop: 8,
        paddingHorizontal: 6,
        borderTopWidth: 1,
    },
    tab: { width: 66, alignItems: "center", gap: 4 },
    label: { fontFamily: FONT.sansMedium, fontSize: 10.5 },
    add: {
        width: 50,
        height: 36,
        borderRadius: 4,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 2,
    },
});
