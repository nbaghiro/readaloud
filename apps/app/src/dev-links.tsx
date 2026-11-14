import { isServiceError } from "@readaloud/core/service-error";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { FONT } from "./fonts.ts";
import { signInAsDemo, signOut } from "./session.ts";
import { usePalette } from "./use-palette.ts";

/**
 * `readaloud://dev/<account>`: signs in as a demo account (`researcher`, `systems`, `maths`,
 * `new`) or signs out (`out`) without taps, for Maestro flows and screenshots. Development only.
 */
export function DevLink() {
    const palette = usePalette();
    const { account } = useLocalSearchParams<{ account: string }>();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const key = demoFixtures?.accounts.find((candidate) => candidate.key === account)?.key;
        const work: Promise<void> =
            account === "out"
                ? signOut()
                : key === undefined
                  ? Promise.reject(new Error(`There's no demo account called "${account}".`))
                  : signInAsDemo(key satisfies DemoAccount["key"]);
        work.then(
            () => router.replace("/"),
            (caught: unknown) =>
                setError(
                    isServiceError(caught) || caught instanceof Error
                        ? caught.message
                        : "Something went wrong.",
                ),
        );
    }, [account]);

    return (
        <View style={[styles.page, { backgroundColor: palette.bg }]}>
            {error === null ? (
                <ActivityIndicator color={palette.ink3} />
            ) : (
                <Text style={[styles.text, { color: palette.ink2 }]}>{error}</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1, alignItems: "center", justifyContent: "center", padding: 22 },
    text: { fontFamily: FONT.sans, fontSize: 15, textAlign: "center" },
});
