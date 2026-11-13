import { Tabs } from "expo-router/tabs";
import { FONT } from "./fonts.ts";
import { usePalette } from "./use-palette.ts";

/**
 * Library, Discover, Folders and Settings, with the add button in the middle. The Journal tab bar
 * and the mini player replace the default bar.
 */
export function TabsLayout() {
    const palette = usePalette();
    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                sceneStyle: { backgroundColor: palette.bg },
                tabBarActiveTintColor: palette.accent,
                tabBarInactiveTintColor: palette.ink3,
                tabBarStyle: { backgroundColor: palette.bg, borderTopColor: palette.rule },
                tabBarLabelStyle: { fontFamily: FONT.sansMedium, fontSize: 10.5 },
            }}
        >
            <Tabs.Screen name="index" options={{ title: "Library" }} />
            <Tabs.Screen name="discover" options={{ title: "Discover" }} />
            <Tabs.Screen name="library" options={{ title: "Folders" }} />
            <Tabs.Screen name="settings" options={{ title: "Settings" }} />
        </Tabs>
    );
}
