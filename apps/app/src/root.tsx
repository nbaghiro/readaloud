import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LogBox, View } from "react-native";
import { useNotificationOpens } from "./notification-opens.ts";
import { Splash } from "./splash.tsx";
import { useStartup } from "./startup.ts";
import { usePalette } from "./use-palette.ts";

// Expo Router warns when a Stack.Protected guard flips (signing out, or the dev account switch)
// while some of its routes aren't mounted. Nothing is lost; the guard's redirect still runs.
LogBox.ignoreLogs(["The action 'REMOVE_ROUTES'"]);

const SHEET = {
    presentation: "formSheet",
    sheetGrabberVisible: true,
    sheetCornerRadius: 10,
    sheetAllowedDetents: "fitToContents",
} as const;

export function Root() {
    const { ready, signedIn, onboarded } = useStartup();
    return (
        <>
            {ready ? <Screens signedIn={signedIn} onboarded={onboarded} /> : <Blank />}
            <Splash ready={ready} />
        </>
    );
}

function Blank() {
    return <View style={{ flex: 1, backgroundColor: usePalette().bg }} />;
}

function Screens({ signedIn, onboarded }: { signedIn: boolean; onboarded: boolean }) {
    const palette = usePalette();
    useNotificationOpens(signedIn && onboarded);
    // Expo Router's own fallback picks a route by its sort order, not by declaration, so each
    // guard names where the app opens instead.
    const home = !signedIn ? "/sign-in" : onboarded ? "/" : "/onboarding";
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
                <Stack.Protected guard={signedIn && onboarded} redirectTo={home}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="reader/[id]" />
                    <Stack.Screen name="player" options={{ presentation: "modal" }} />
                    <Stack.Screen name="notes/[id]" options={{ presentation: "modal" }} />
                    <Stack.Screen
                        name="scan"
                        options={{ presentation: "fullScreenModal", statusBarStyle: "light" }}
                    />
                    <Stack.Screen name="link" />
                    <Stack.Screen name="job/[id]" options={{ presentation: "fullScreenModal" }} />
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
                        <Stack.Screen name="dev/checks" />
                        <Stack.Screen name="dev/narrate" />
                    </Stack.Protected>
                </Stack.Protected>
                <Stack.Protected guard={signedIn} redirectTo={home}>
                    <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
                </Stack.Protected>
                <Stack.Protected guard={signedIn && !onboarded} redirectTo={home}>
                    <Stack.Screen name="onboarding" />
                </Stack.Protected>
                <Stack.Protected guard={!signedIn} redirectTo={home}>
                    <Stack.Screen name="sign-in" />
                    <Stack.Protected guard={__DEV__}>
                        <Stack.Screen name="sheet/demo-accounts" options={sheet} />
                    </Stack.Protected>
                </Stack.Protected>
                <Stack.Protected guard={__DEV__}>
                    <Stack.Screen name="dev/[account]" />
                </Stack.Protected>
            </Stack>
        </>
    );
}
