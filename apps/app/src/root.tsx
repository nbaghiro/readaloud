import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { useStartup } from "./startup.ts";
import { usePalette } from "./use-palette.ts";

const SHEET = {
    presentation: "formSheet",
    sheetGrabberVisible: true,
    sheetCornerRadius: 10,
    sheetAllowedDetents: "fitToContents",
} as const;

export function Root() {
    const palette = usePalette();
    const { ready, signedIn, onboarded } = useStartup();
    if (!ready) return <View style={{ flex: 1, backgroundColor: palette.bg }} />;
    const sheet = { ...SHEET, contentStyle: { backgroundColor: palette.surface } };
    return (
        <>
            <StatusBar style="auto" />
            <Stack
                screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: palette.bg },
                }}
            >
                <Stack.Protected guard={signedIn && onboarded}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="reader/[id]" />
                    <Stack.Screen name="player" options={{ presentation: "modal" }} />
                    <Stack.Screen name="notes/[id]" />
                    <Stack.Screen name="scan" options={{ presentation: "fullScreenModal" }} />
                    <Stack.Screen name="link" />
                    <Stack.Screen name="job/[id]" options={{ presentation: "modal" }} />
                    <Stack.Screen name="sheet/add" options={sheet} />
                    <Stack.Screen name="sheet/email" options={sheet} />
                    <Stack.Screen name="sheet/paste" options={sheet} />
                    <Stack.Screen name="sheet/account" options={sheet} />
                    <Stack.Screen name="sheet/speed" options={sheet} />
                    <Stack.Screen name="sheet/voice" options={sheet} />
                    <Stack.Screen name="sheet/sections" options={sheet} />
                    <Stack.Screen name="sheet/display" options={sheet} />
                    <Stack.Protected guard={__DEV__}>
                        <Stack.Screen name="dev" options={{ presentation: "card" }} />
                    </Stack.Protected>
                </Stack.Protected>
                {/* Each screen is declared once; the first one allowed is where the app opens. */}
                <Stack.Screen name="onboarding" />
                <Stack.Protected guard={!signedIn}>
                    <Stack.Screen name="sign-in" />
                </Stack.Protected>
                <Stack.Protected guard={signedIn}>
                    <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
                </Stack.Protected>
            </Stack>
        </>
    );
}
