import { isServiceError } from "@readaloud/core/service-error";
import { countOf } from "@readaloud/core/number-words";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { demoSignIn } from "./backend.ts";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { FONT } from "./fonts.ts";
import { Initial } from "./initial.tsx";
import { OptionRow } from "./option-row.tsx";
import { signInAsDemo } from "./session.ts";
import { SheetPage } from "./sheet-page.tsx";
import { usePalette } from "./use-palette.ts";

const PLAN_LABEL: Record<DemoAccount["plan"], (days: number) => string> = {
    trial: (days) => `Free trial, day ${days}`,
    active: () => "Yearly plan",
    expired: (days) => `Trial ended ${days} ${days === 1 ? "day" : "days"} ago`,
    free: () => "Free, not onboarded",
};

/** Papers the account will hold: those in its manifest that the fixtures include. */
function paperCount(account: DemoAccount): number {
    const built = new Set(demoFixtures?.papers.map((paper) => paper.arxivId));
    return account.papers.filter((paper) => built.has(paper.arxivId)).length;
}

/**
 * The demo accounts, opened from the dashed line under the sign-in form. Development builds
 * only: the route is guarded by `__DEV__` and the fixtures are null in a release bundle.
 */
export function DemoAccountsSheet() {
    return __DEV__ ? <DemoAccounts /> : null;
}

function DemoAccounts() {
    const palette = usePalette();
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    if (demoSignIn === null || demoFixtures === null) return null;

    const pick = async (account: DemoAccount) => {
        setBusy(account.key);
        setError(null);
        try {
            await signInAsDemo(account.key);
        } catch (caught) {
            setError(
                isServiceError(caught) ? caught.message : "Something went wrong. Please try again.",
            );
            setBusy(null);
        }
    };

    return (
        <SheetPage
            title="Demo accounts"
            subtitle={`Development build. Each account signs in at once with its own papers and plan. The code for any address is ${demoSignIn.code}.`}
        >
            {error !== null ? (
                <Text
                    accessibilityRole="alert"
                    style={[styles.error, { color: palette.ink, borderLeftColor: palette.accent }]}
                >
                    {error}
                </Text>
            ) : null}
            {demoFixtures.accounts.map((account, i) => (
                <OptionRow
                    key={account.key}
                    first={i === 0}
                    title={account.name ?? "New reader"}
                    note={`${account.email}\n${PLAN_LABEL[account.plan](account.planDays ?? 0)} · ${countOf(paperCount(account), "paper")}`}
                    leading={<Initial name={account.name ?? account.key} />}
                    trailing={
                        busy === account.key ? <ActivityIndicator color={palette.accent} /> : null
                    }
                    onPress={() => {
                        if (busy === null) pick(account).catch(() => undefined);
                    }}
                    style={i === 0 ? styles.first : undefined}
                />
            ))}
        </SheetPage>
    );
}

const styles = StyleSheet.create({
    first: { marginTop: 8 },
    error: {
        fontFamily: FONT.sans,
        fontSize: 14,
        lineHeight: 20,
        marginTop: 12,
        paddingLeft: 11,
        borderLeftWidth: 2,
    },
});
