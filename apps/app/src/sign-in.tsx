import { isServiceError } from "@readaloud/core/service-error";
import { cleanCode, CODE_LENGTH, resendWait } from "@readaloud/core/sign-in-code";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { DEV_CODE } from "./fake-account.ts";
import { FONT } from "./fonts.ts";
import { requestCode, signIn, signInAsDemo, useSession } from "./session.ts";
import type { Palette } from "./theme.ts";
import { usePalette } from "./use-palette.ts";

type Step = { kind: "email" } | { kind: "code"; email: string; sentAt: number };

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
    const codeInput = useRef<ComponentRef<typeof TextInput>>(null);
    const styles = makeStyles(palette);

    const wait = step.kind === "code" ? resendWait(step.sentAt, now) : 0;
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
            setStep({ kind: "code", email: request.email, sentAt: Date.now() });
            setNow(Date.now());
            setCode("");
            setTimeout(() => codeInput.current?.focus(), 50);
        } catch (caught) {
            setError(errorMessage(caught));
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
        if (step.kind === "code") {
            setStep({ kind: "email" });
            setError(null);
        } else if (router.canGoBack()) {
            router.back();
        } else {
            router.replace("/onboarding");
        }
    };

    return (
        <KeyboardAvoidingView behavior="padding" style={[styles.page, { paddingTop: insets.top }]}>
            <View style={styles.topbar}>
                <Pressable
                    onPress={back}
                    style={styles.iconButton}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    hitSlop={6}
                >
                    <Svg width={24} height={24} viewBox="0 0 24 24">
                        <Path
                            d="M15 5l-7 7 7 7"
                            stroke={palette.ink}
                            strokeWidth={1.7}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                        />
                    </Svg>
                </Pressable>
            </View>
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
            >
                {step.kind === "email" ? (
                    <>
                        <Text style={styles.title} accessibilityRole="header">
                            Sign in
                        </Text>
                        <Text style={styles.lead}>
                            Sign in with your email address and a 6 digit code.
                        </Text>
                        <View style={styles.field}>
                            <TextInput
                                value={email}
                                onChangeText={setEmail}
                                placeholder="amara@example.org"
                                placeholderTextColor={palette.ink3}
                                keyboardType="email-address"
                                textContentType="emailAddress"
                                autoComplete="email"
                                autoCapitalize="none"
                                autoCorrect={false}
                                returnKeyType="next"
                                onSubmitEditing={() => {
                                    sendCode(email).catch(() => undefined);
                                }}
                                style={styles.input}
                                accessibilityLabel="Email address"
                            />
                        </View>
                    </>
                ) : (
                    <>
                        <Text style={styles.title} accessibilityRole="header">
                            Enter the code
                        </Text>
                        <Text style={styles.lead}>Enter the 6 digit code for {step.email}.</Text>
                        <View style={styles.field}>
                            <TextInput
                                ref={codeInput}
                                value={code}
                                onChangeText={changeCode}
                                placeholder="000000"
                                placeholderTextColor={palette.line2}
                                keyboardType="number-pad"
                                textContentType="oneTimeCode"
                                autoComplete="one-time-code"
                                maxLength={CODE_LENGTH + 2}
                                style={[styles.input, styles.codeInput]}
                                accessibilityLabel="Sign-in code"
                            />
                        </View>
                    </>
                )}

                {error !== null && (
                    <Text
                        style={styles.error}
                        accessibilityRole="alert"
                        accessibilityLiveRegion="polite"
                    >
                        {error}
                    </Text>
                )}

                <View style={styles.actions}>
                    <Pressable
                        onPress={() => {
                            if (step.kind === "email") sendCode(email).catch(() => undefined);
                            else submitCode(code).catch(() => undefined);
                        }}
                        disabled={busy !== null}
                        style={({ pressed }) => [
                            styles.button,
                            { backgroundColor: pressed ? palette.fillHi : palette.fill },
                        ]}
                        accessibilityRole="button"
                    >
                        {busy === "email" || busy === "code" ? (
                            <ActivityIndicator color={palette.onAccent} />
                        ) : (
                            <Text style={styles.buttonText}>
                                {step.kind === "email" ? "Continue" : "Sign in"}
                            </Text>
                        )}
                    </Pressable>
                    {step.kind === "code" && (
                        <Pressable
                            onPress={() => {
                                sendCode(step.email).catch(() => undefined);
                            }}
                            disabled={wait > 0 || busy !== null}
                            style={styles.ghost}
                            accessibilityRole="button"
                        >
                            <Text style={[styles.ghostText, wait > 0 && { color: palette.ink3 }]}>
                                {wait > 0 ? `Send a new code in ${wait} s` : "Send a new code"}
                            </Text>
                        </Pressable>
                    )}
                </View>

                {__DEV__ && (
                    <Text style={styles.devNote}>Development build: the code is {DEV_CODE}.</Text>
                )}

                {__DEV__ && demoFixtures !== null && step.kind === "email" && (
                    <View>
                        <View style={styles.sectionHead}>
                            <Text style={styles.label}>Demo accounts</Text>
                        </View>
                        <View style={styles.group}>
                            {demoFixtures.accounts.map((account) => (
                                <Pressable
                                    key={account.key}
                                    onPress={() => {
                                        demo(account).catch(() => undefined);
                                    }}
                                    disabled={busy !== null}
                                    style={({ pressed }) => [
                                        styles.row,
                                        pressed && { backgroundColor: palette.sunk },
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Sign in as ${account.name ?? account.email}`}
                                >
                                    <View style={styles.initial}>
                                        <Text style={styles.initialText}>
                                            {(account.name ?? account.key)[0]?.toUpperCase()}
                                        </Text>
                                    </View>
                                    <View style={styles.rowText}>
                                        <Text style={styles.rowTitle}>
                                            {account.name ?? "New reader"}
                                        </Text>
                                        <Text style={styles.rowSub} numberOfLines={1}>
                                            {account.email}
                                        </Text>
                                        <Text style={styles.rowSub}>
                                            {PLAN_LABEL[account.plan](account.planDays ?? 0)} ·{" "}
                                            {paperCount(account)}{" "}
                                            {paperCount(account) === 1 ? "paper" : "papers"}
                                        </Text>
                                    </View>
                                    {busy === account.key && (
                                        <ActivityIndicator color={palette.accent} />
                                    )}
                                </Pressable>
                            ))}
                        </View>
                    </View>
                )}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

function makeStyles(palette: Palette) {
    return StyleSheet.create({
        page: { flex: 1, backgroundColor: palette.bg },
        topbar: {
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 12,
            minHeight: 50,
        },
        iconButton: {
            width: 40,
            height: 40,
            borderRadius: 8,
            alignItems: "center",
            justifyContent: "center",
        },
        title: {
            fontFamily: FONT.serifMedium,
            fontSize: 32,
            lineHeight: 36,
            letterSpacing: -0.3,
            color: palette.ink,
            marginTop: 8,
            marginHorizontal: 22,
            marginBottom: 10,
        },
        lead: {
            fontFamily: FONT.sans,
            fontSize: 15.5,
            lineHeight: 23,
            color: palette.ink2,
            marginHorizontal: 22,
            marginBottom: 22,
        },
        field: {
            height: 48,
            marginHorizontal: 22,
            paddingHorizontal: 14,
            borderRadius: 4,
            borderWidth: 1.5,
            borderColor: palette.line2,
            backgroundColor: palette.surface,
            justifyContent: "center",
        },
        input: { fontFamily: FONT.sans, fontSize: 15, color: palette.ink, height: 44 },
        codeInput: { fontFamily: FONT.sansMedium, fontSize: 22, letterSpacing: 8 },
        error: {
            fontFamily: FONT.sans,
            fontSize: 13.5,
            lineHeight: 19,
            color: palette.ink,
            marginHorizontal: 22,
            marginTop: 10,
            paddingLeft: 10,
            borderLeftWidth: 2,
            borderLeftColor: palette.accent,
        },
        actions: { marginHorizontal: 22, marginTop: 18, gap: 4 },
        button: { height: 50, borderRadius: 4, alignItems: "center", justifyContent: "center" },
        buttonText: { fontFamily: FONT.sansSemiBold, fontSize: 16, color: palette.onAccent },
        ghost: { height: 44, alignItems: "center", justifyContent: "center" },
        ghostText: { fontFamily: FONT.sansSemiBold, fontSize: 15, color: palette.accent },
        devNote: {
            fontFamily: FONT.sans,
            fontSize: 13,
            color: palette.ink3,
            marginHorizontal: 22,
            marginTop: 10,
            textAlign: "center",
        },
        sectionHead: { marginTop: 26, marginBottom: 8, marginHorizontal: 22 },
        label: {
            fontFamily: FONT.sansMedium,
            fontSize: 11.5,
            letterSpacing: 0.7,
            textTransform: "uppercase",
            color: palette.ink3,
        },
        group: { paddingHorizontal: 22 },
        row: {
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingVertical: 12,
            borderTopWidth: StyleSheet.hairlineWidth * 2,
            borderTopColor: palette.line,
        },
        initial: {
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: palette.wash,
            alignItems: "center",
            justifyContent: "center",
        },
        initialText: { fontFamily: FONT.sansSemiBold, fontSize: 13, color: palette.accent },
        rowText: { flex: 1, minWidth: 0 },
        rowTitle: { fontFamily: FONT.sansMedium, fontSize: 15, color: palette.ink },
        rowSub: { fontFamily: FONT.sans, fontSize: 12.5, color: palette.ink3, marginTop: 1 },
    });
}
