import { isServiceError } from "@readaloud/core/service-error";
import { countOf } from "@readaloud/core/number-words";
import { cleanCode, CODE_LENGTH, secondsUntil } from "@readaloud/core/sign-in-code";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { demoSignIn } from "./backend.ts";
import { Button, IconButton } from "./button.tsx";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { Field } from "./field.tsx";
import { FONT } from "./fonts.ts";
import { Initial } from "./initial.tsx";
import { Group, OptionRow } from "./option-row.tsx";
import { SectionLabel } from "./section-label.tsx";
import { requestCode, signIn, signInAsDemo, useSession } from "./session.ts";
import { usePalette } from "./use-palette.ts";

/** `resendAt` comes from the service: its code request, or a rate limit's `retryAfter`. */
type Step = { kind: "email" } | { kind: "code"; email: string; resendAt: number };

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

function errorMessage(error: unknown): string {
    if (isServiceError(error)) return error.message;
    return "Something went wrong. Please try again.";
}

export function SignIn() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const session = useSession();
    const [step, setStep] = useState<Step>({ kind: "email" });
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(
        session.status === "signedOut" && session.error ? session.error.message : null,
    );
    const [now, setNow] = useState(() => Date.now());

    const wait = step.kind === "code" ? secondsUntil(step.resendAt, now) : 0;
    useEffect(() => {
        if (wait <= 0) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [wait]);

    const sendCode = async (address: string) => {
        setBusy("email");
        setError(null);
        try {
            const request = await requestCode(address);
            setStep({ kind: "code", email: request.email, resendAt: request.resendAt });
            setNow(Date.now());
            setCode("");
        } catch (caught) {
            setError(errorMessage(caught));
            if (step.kind === "code" && isServiceError(caught, "rate_limited")) {
                const retryAfter = caught.retryAfter;
                if (retryAfter !== null) {
                    setStep({ ...step, resendAt: Date.now() + retryAfter * 1000 });
                    setNow(Date.now());
                }
            }
        } finally {
            setBusy(null);
        }
    };

    const submitCode = async (value: string) => {
        if (step.kind !== "code" || busy !== null) return;
        setBusy("code");
        setError(null);
        try {
            await signIn(step.email, value);
        } catch (caught) {
            setError(errorMessage(caught));
            if (isServiceError(caught, "expired")) setCode("");
            setBusy(null);
        }
    };

    const changeCode = (text: string) => {
        const digits = cleanCode(text);
        setCode(digits);
        if (digits.length === CODE_LENGTH) {
            submitCode(digits).catch(() => undefined);
        }
    };

    const demo = async (account: DemoAccount) => {
        setBusy(account.key);
        setError(null);
        try {
            await signInAsDemo(account.key);
        } catch (caught) {
            setError(errorMessage(caught));
            setBusy(null);
        }
    };

    const back = () => {
        setStep({ kind: "email" });
        setError(null);
    };

    return (
        <KeyboardAvoidingView
            behavior="padding"
            style={[styles.page, { backgroundColor: palette.bg, paddingTop: insets.top }]}
        >
            <View style={styles.topbar}>
                {step.kind === "code" ? (
                    <IconButton icon="chevL" label="Back" onPress={back} />
                ) : null}
            </View>
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
            >
                <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
                    {step.kind === "email" ? "Sign in" : "Enter the code"}
                </Text>
                <Text style={[styles.lead, { color: palette.ink2 }]}>
                    {step.kind === "email"
                        ? "Sign in with your email address and a 6 digit code."
                        : `Enter the 6 digit code sent to ${step.email}.`}
                </Text>
                {step.kind === "email" ? (
                    <Field
                        icon="mail"
                        value={email}
                        onChangeText={setEmail}
                        placeholder="amara@example.org"
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="next"
                        onSubmitEditing={() => {
                            sendCode(email).catch(() => undefined);
                        }}
                        accessibilityLabel="Email address"
                    />
                ) : (
                    <Field
                        autoFocus
                        value={code}
                        onChangeText={changeCode}
                        placeholder="000000"
                        keyboardType="number-pad"
                        textContentType="oneTimeCode"
                        autoComplete="one-time-code"
                        maxLength={CODE_LENGTH + 2}
                        accessibilityLabel="Sign-in code"
                    />
                )}

                {error !== null ? (
                    <Text
                        style={[
                            styles.error,
                            { color: palette.ink, borderLeftColor: palette.accent },
                        ]}
                        accessibilityRole="alert"
                        accessibilityLiveRegion="polite"
                    >
                        {error}
                    </Text>
                ) : null}

                <View style={styles.actions}>
                    <Button
                        label={step.kind === "email" ? "Continue" : "Sign in"}
                        busy={busy === "email" || busy === "code"}
                        disabled={busy !== null}
                        onPress={() => {
                            if (step.kind === "email") sendCode(email).catch(() => undefined);
                            else submitCode(code).catch(() => undefined);
                        }}
                    />
                    {step.kind === "code" ? (
                        <Button
                            kind="ghost"
                            label={wait > 0 ? `Send a new code in ${wait} s` : "Send a new code"}
                            disabled={wait > 0 || busy !== null}
                            onPress={() => {
                                sendCode(step.email).catch(() => undefined);
                            }}
                        />
                    ) : null}
                </View>

                {__DEV__ && demoSignIn !== null ? (
                    <Text style={[styles.devNote, { color: palette.ink3 }]}>
                        Development build: the code is {demoSignIn.code}.
                    </Text>
                ) : null}

                {__DEV__ &&
                demoSignIn !== null &&
                demoFixtures !== null &&
                step.kind === "email" ? (
                    <>
                        <SectionLabel title="Demo accounts" />
                        <Group>
                            {demoFixtures.accounts.map((account, i) => (
                                <OptionRow
                                    key={account.key}
                                    first={i === 0}
                                    title={account.name ?? "New reader"}
                                    note={`${account.email}\n${PLAN_LABEL[account.plan](account.planDays ?? 0)} · ${countOf(paperCount(account), "paper")}`}
                                    leading={<Initial name={account.name ?? account.key} />}
                                    trailing={
                                        busy === account.key ? (
                                            <ActivityIndicator color={palette.accent} />
                                        ) : null
                                    }
                                    onPress={() => {
                                        if (busy === null) demo(account).catch(() => undefined);
                                    }}
                                />
                            ))}
                        </Group>
                    </>
                ) : null}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    topbar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, minHeight: 50 },
    title: {
        fontFamily: FONT.serifMedium,
        fontSize: 32,
        lineHeight: 36,
        letterSpacing: -0.3,
        marginTop: 4,
        marginHorizontal: 22,
        marginBottom: 10,
    },
    lead: {
        fontFamily: FONT.sans,
        fontSize: 15.5,
        lineHeight: 23,
        marginHorizontal: 22,
        marginBottom: 22,
    },
    error: {
        fontFamily: FONT.sans,
        fontSize: 13.5,
        lineHeight: 19,
        marginHorizontal: 22,
        marginTop: 10,
        paddingLeft: 10,
        borderLeftWidth: 2,
    },
    actions: { marginHorizontal: 22, marginTop: 18, gap: 4 },
    devNote: {
        fontFamily: FONT.sans,
        fontSize: 13,
        marginHorizontal: 22,
        marginTop: 10,
        textAlign: "center",
    },
});
