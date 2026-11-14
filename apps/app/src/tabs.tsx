import { formatClock } from "@readaloud/core/timing";
import { router } from "expo-router";
import { Tabs, type BottomTabBarProps } from "expo-router/tabs";
import { View } from "react-native";
import { MiniPlayer } from "./mini-player.tsx";
import { useNowReading } from "./now-reading.ts";
import { TabBar, type TabItem } from "./tab-bar.tsx";
import { usePalette } from "./use-palette.ts";

const TABS: readonly TabItem[] = [
    { name: "index", label: "Library", icon: "home" },
    { name: "discover", label: "Discover", icon: "compass" },
    { name: "library", label: "Folders", icon: "library" },
    { name: "settings", label: "Settings", icon: "sliders" },
];

/** Library, Discover, Folders and Settings, with the mini player and the add button. */
export function TabsLayout() {
    const palette = usePalette();
    return (
        <Tabs
            tabBar={(props) => <Dock {...props} />}
            screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: palette.bg } }}
        >
            {TABS.map((tab) => (
                <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
            ))}
        </Tabs>
    );
}

function Dock({ state, navigateToTab }: BottomTabBarProps) {
    const now = useNowReading();
    const current = state.routes[state.index]?.name ?? "index";
    // Until playback has its own store, every control opens the reader where it left off.
    const open = () => {
        if (now !== null) router.push({ pathname: "/reader/[id]", params: { id: now.item.id } });
    };
    return (
        <View>
            {now !== null ? (
                <MiniPlayer
                    meta={[
                        "now reading",
                        ...(now.section !== null ? [now.section] : []),
                        `${formatClock(now.msLeft)} left`,
                    ].join(" · ")}
                    title={now.item.title}
                    playing={false}
                    onOpen={open}
                    onPrevious={open}
                    onToggle={open}
                />
            ) : null}
            <TabBar
                tabs={TABS}
                current={current}
                onTab={(name) => {
                    const route = state.routes.find((candidate) => candidate.name === name);
                    if (route !== undefined && name !== current) navigateToTab(route.key);
                }}
                onAdd={() => router.push("/sheet/add")}
            />
        </View>
    );
}
