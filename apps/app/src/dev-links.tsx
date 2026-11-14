import type { PlanState } from "@readaloud/core/purchases";
import { isServiceError } from "@readaloud/core/service-error";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { FONT } from "./fonts.ts";
import { setStubPlan } from "./purchases-stub.ts";
import { resetToFixtures, signInAsDemo, signOut } from "./session.ts";
import { usePalette } from "./use-palette.ts";

/**
 * `readaloud://dev/<account>`: signs in as a demo account (`researcher`, `systems`, `maths`,
 * `new`) or signs out (`out`) without taps, for Maestro flows and screenshots. `?reset=1` seeds
 * the account fresh from the fixtures and `?plan=free|trial|active|expired` sets the stub's plan,
 * so each flow starts from the same state. Development only.
 */

const PLANS: readonly PlanState[] = ["free", "trial", "active", "expired"];

async function arrive(key: DemoAccount["key"], reset: boolean, plan: PlanState | null) {
    await signInAsDemo(key);
    if (reset) await resetToFixtures();
    if (plan !== null) await setStubPlan(plan);
}
export function DevLink() {
    const palette = usePalette();
    const { account, reset, plan } = useLocalSearchParams<{
        account: string;
        reset?: string;
        plan?: string;
    }>();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const key = demoFixtures?.accounts.find((candidate) => candidate.key === account)?.key;
        const work: Promise<void> =
            account === "out"
                ? signOut({ discard: true }).then(() => undefined)
                : key === undefined
                  ? Promise.reject(new Error(`There's no demo account called "${account}".`))
                  : arrive(
                        key,
                        reset === "1",
                        PLANS.find((candidate) => candidate === plan) ?? null,
                    );
        work.then(
            () => router.replace("/"),
            (caught: unknown) =>
                setError(
                    isServiceError(caught) || caught instanceof Error
                        ? caught.message
                        : "Something went wrong.",
                ),
        );
    }, [account, reset, plan]);

    return (
        <View testID="dev-link" style={[styles.page, { backgroundColor: palette.bg }]}>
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
