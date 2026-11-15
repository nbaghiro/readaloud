import { isServiceError } from "@readaloud/core/service-error";
import { cleanCode, CODE_LENGTH, secondsUntil } from "@readaloud/core/sign-in-code";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import {
    Animated,
    Keyboard,
    KeyboardAvoidingView,
    Pressable,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type LayoutChangeEvent,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { demoSignIn } from "./backend.ts";
import { BRAND, SPLASH_SIZE } from "./brand.ts";
import { Button, IconButton } from "./button.tsx";
import { CodeBoxes } from "./code-boxes.tsx";
import { Field } from "./field.tsx";
import { FONT } from "./fonts.ts";
import { JournalMark, MARK_COLORS } from "./journal-mark.tsx";
import { EASE } from "./motion.ts";
import { DoubleRule } from "./rules.tsx";
import { requestCode, signIn, useSession } from "./session.ts";
import { claimSplashMark, placeSplashMark, useSplashHandoff } from "./splash.tsx";
import { DARK } from "./theme.ts";
import { SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/** `resendAt` comes from the service: its code request, or a rate limit's `retryAfter`. */
type Step = { kind: "email" } | { kind: "code"; email: string; resendAt: number };

const MARK_SIZE = 92;
const RISE_MS = 560;
const FADE_UP = { ms: 420, contents: 60, form: 120, shift: 14 };
/** Below this height the contents lines give their room to the form. */
const ROOMY_HEIGHT = 740;

const CONTENTS = [
    ["i", "Add a paper by its arXiv link, or paste its text."],
    ["ii", "A natural voice reads it, and the sentence it's on stays marked."],
    ["iii", "Citations are skipped. Equations are read in words."],
] as const;

function errorMessage(error: unknown): string {
    if (isServiceError(error)) return error.message;
    return "Something went wrong. Please try again.";
}

function openPage(url: string) {
    WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

/**
 * Signing in, set as a title page: the splash's mark rises into a masthead, three numbered lines
 * say what the app does, and the form sits at the foot. The code step draws six boxes over a
 * one-time-code field, and the sixth digit signs in.
 */
export function SignIn() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const session = useSession();
    const [step, setStep] = useState<Step>({ kind: "email" });
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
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
        setBusy(true);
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
            setBusy(false);
        }
    };

    const submitCode = async (value: string) => {
        if (step.kind !== "code" || busy) return;
        setBusy(true);
        setError(null);
        try {
            await signIn(step.email, value);
        } catch (caught) {
            setError(errorMessage(caught));
            if (isServiceError(caught, "expired")) setCode("");
            setBusy(false);
        }
    };

    const changeCode = (text: string) => {
        const digits = cleanCode(text);
        setCode(digits);
        if (error !== null && digits.length < CODE_LENGTH) setError(null);
        if (digits.length === CODE_LENGTH) submitCode(digits).catch(() => undefined);
    };

    const back = () => {
        setStep({ kind: "email" });
        setError(null);
    };

    return (
        <KeyboardAvoidingView
            behavior="padding"
            style={[
                styles.page,
                {
                    backgroundColor: palette.bg,
                    paddingTop: insets.top,
                    paddingBottom: Math.max(insets.bottom, 12),
                },
            ]}
        >
            {step.kind === "email" ? (
                <EmailStep
                    email={email}
                    onEmail={(text) => {
                        setEmail(text);
                        if (error !== null) setError(null);
                    }}
                    error={error}
                    busy={busy}
                    onContinue={() => {
                        sendCode(email).catch(() => undefined);
                    }}
                />
            ) : (
                <CodeStep
                    email={step.email}
                    code={code}
                    onCode={changeCode}
                    error={error}
                    busy={busy}
                    wait={wait}
                    onBack={back}
                    onResend={() => {
                        sendCode(step.email).catch(() => undefined);
                    }}
                />
            )}
        </KeyboardAvoidingView>
    );
}

function EmailStep({
    email,
    onEmail,
    error,
    busy,
    onContinue,
}: {
    email: string;
    onEmail: (text: string) => void;
    error: string | null;
    busy: boolean;
    onContinue: () => void;
}) {
    const palette = usePalette();
    const { height } = useWindowDimensions();
    const keyboard = useKeyboardShown();
    const rise = useMarkRise();
    const roomy = height >= ROOMY_HEIGHT && !keyboard;

    return (
        <>
            <View style={styles.top}>
                <View onLayout={rise.onLayout}>
                    <Animated.View style={{ transform: rise.transform }}>
                        <JournalMark
                            size={MARK_SIZE}
                            colors={MARK_COLORS[palette === DARK ? "dark" : "light"]}
                        />
                    </Animated.View>
                </View>
                <FadeUp progress={rise.contents} style={styles.mast}>
                    <Text
                        accessibilityRole="header"
                        style={[styles.mastTitle, { color: palette.ink }]}
                    >
                        {BRAND.wordmark}
                    </Text>
                    <View style={styles.mastNotes}>
                        <SmallCaps size={13} color={palette.ink2}>
                            sign in
                        </SmallCaps>
                        <SmallCaps size={13} color={palette.ink2}>
                            email, then a code
                        </SmallCaps>
                    </View>
                    <DoubleRule style={styles.double} />
                </FadeUp>
                {roomy ? (
                    <FadeUp progress={rise.contents} style={styles.contents}>
                        {CONTENTS.map(([numeral, line]) => (
                            <View
                                key={numeral}
                                style={[styles.contentsRow, { borderBottomColor: palette.line }]}
                            >
                                <SmallCaps
                                    size={15}
                                    tracking={0.05}
                                    color={palette.accent}
                                    style={styles.numeral}
                                >
                                    {numeral}
                                </SmallCaps>
                                <Text style={[styles.contentsText, { color: palette.ink }]}>
                                    {line}
                                </Text>
                            </View>
                        ))}
                    </FadeUp>
                ) : null}
            </View>
            <FadeUp progress={rise.form} style={styles.form}>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <SmallCaps size={13} tracking={0.07} color={palette.ink3} style={styles.label}>
                        Email address
                    </SmallCaps>
                </View>
                <Field
                    icon="mail"
                    value={email}
                    onChangeText={onEmail}
                    placeholder="amara@example.org"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={onContinue}
                    accessibilityLabel="Email address"
                    style={[styles.field, error !== null && { borderColor: palette.ink }]}
                />
                {error !== null ? <ErrorLine message={error} /> : null}
                <Button label="Continue" busy={busy} onPress={onContinue} style={styles.button} />
                <Text style={[styles.fine, { color: palette.ink3 }]}>
                    We&apos;ll email you a 6 digit code. There&apos;s no password.{"\n"}By
                    continuing you agree to the{" "}
                    <Text
                        accessibilityRole="link"
                        onPress={() => openPage(BRAND.termsUrl)}
                        style={{ color: palette.accent }}
                    >
                        Terms
                    </Text>{" "}
                    and the{" "}
                    <Text
                        accessibilityRole="link"
                        onPress={() => openPage(BRAND.privacyUrl)}
                        style={{ color: palette.accent }}
                    >
                        Privacy Policy
                    </Text>
                    .
                </Text>
                {__DEV__ && demoSignIn !== null ? <DemoAccountsLine /> : null}
            </FadeUp>
        </>
    );
}

function DemoAccountsLine() {
    const palette = usePalette();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel="Demo accounts"
            accessibilityHint="Development build"
            onPress={() => router.push("/sheet/demo-accounts")}
            style={({ pressed }) => [
                styles.devLine,
                { borderTopColor: palette.line2, opacity: pressed ? 0.6 : 1 },
            ]}
        >
            <Text style={[styles.devText, { color: palette.ink3 }]}>
                Development build ·{" "}
                <Text style={[styles.devLink, { color: palette.accent }]}>Demo accounts</Text>
            </Text>
        </Pressable>
    );
}

function CodeStep({
    email,
    code,
    onCode,
    error,
    busy,
    wait,
    onBack,
    onResend,
}: {
    email: string;
    code: string;
    onCode: (text: string) => void;
    error: string | null;
    busy: boolean;
    wait: number;
    onBack: () => void;
    onResend: () => void;
}) {
    const palette = usePalette();
    return (
        <>
            <View style={styles.bar}>
                <IconButton icon="chevL" label="Back" onPress={onBack} />
                <View pointerEvents="none" style={styles.barMiddle}>
                    <JournalMark
                        size={26}
                        colors={MARK_COLORS[palette === DARK ? "dark" : "light"]}
                    />
                    <Text style={[styles.barTitle, { color: palette.ink }]}>{BRAND.wordmark}</Text>
                </View>
            </View>
            <View style={styles.code}>
                <DoubleRule style={styles.codeRule} />
                <View style={styles.kick}>
                    <SmallCaps size={13} tracking={0.07} color={palette.ink3}>
                        sign in
                    </SmallCaps>
                    <SmallCaps size={13} tracking={0.07} color={palette.ink3}>
                        2 of 2
                    </SmallCaps>
                </View>
                <Text accessibilityRole="header" style={[styles.codeTitle, { color: palette.ink }]}>
                    Enter the code
                </Text>
                <Text style={[styles.sentTo, { color: palette.ink2 }]}>
                    We sent a 6 digit code to{" "}
                    <Text style={[styles.address, { color: palette.ink }]}>{email}</Text>.{" "}
                    <Text
                        accessibilityRole="button"
                        onPress={onBack}
                        style={[styles.change, { color: palette.accent }]}
                    >
                        Change
                    </Text>
                </Text>
                <View style={styles.boxes}>
                    <CodeBoxes
                        value={code}
                        length={CODE_LENGTH}
                        error={error !== null && code.length === CODE_LENGTH}
                        onChange={onCode}
                    />
                </View>
                {error !== null ? <ErrorLine message={error} /> : null}
                {wait > 0 ? (
                    <Text style={[styles.resend, { color: palette.ink3 }]}>
                        Send a new code in {wait} s
                    </Text>
                ) : (
                    <Text
                        accessibilityRole="button"
                        onPress={busy ? undefined : onResend}
                        style={[styles.resend, styles.resendLink, { color: palette.accent }]}
                    >
                        Send a new code
                    </Text>
                )}
                {__DEV__ && demoSignIn !== null ? (
                    <Text style={[styles.fine, styles.devCode, { color: palette.ink3 }]}>
                        Development build: the code is {demoSignIn.code}.
                    </Text>
                ) : null}
            </View>
        </>
    );
}

/** A service's message: ink text with the ink-blue rule on its left. */
function ErrorLine({ message }: { message: string }) {
    const palette = usePalette();
    return (
        <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.error, { color: palette.ink, borderLeftColor: palette.accent }]}
        >
            {message}
        </Text>
    );
}

function FadeUp({
    progress,
    style,
    children,
}: {
    progress: Animated.Value;
    style?: StyleProp<ViewStyle>;
    children: ReactNode;
}) {
    return (
        <Animated.View
            style={[
                style,
                {
                    opacity: progress,
                    transform: [
                        {
                            translateY: progress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [FADE_UP.shift, 0],
                            }),
                        },
                    ],
                },
            ]}
        >
            {children}
        </Animated.View>
    );
}

function useKeyboardShown(): boolean {
    const [shown, setShown] = useState(false);
    useEffect(() => {
        const show = Keyboard.addListener("keyboardWillShow", () => setShown(true));
        const hide = Keyboard.addListener("keyboardWillHide", () => setShown(false));
        return () => {
            show.remove();
            hide.remove();
        };
    }, []);
    return shown;
}

/**
 * The splash hand-off. On launch the mark starts exactly where the splash draws it, at the
 * splash's size in the middle of the screen; once the splash has gone it rises into its slot
 * while the masthead, contents and form fade up. With Reduce Motion on, or when the splash
 * has already gone (after signing out), everything is simply in place.
 */
function useMarkRise() {
    const { gone, reduce, placed } = useSplashHandoff();
    const [claimed] = useState(!gone);
    const [values] = useState(() => ({
        x: new Animated.Value(0),
        y: new Animated.Value(0),
        scale: new Animated.Value(1),
        contents: new Animated.Value(gone ? 1 : 0),
        form: new Animated.Value(gone ? 1 : 0),
    }));
    const [slot, setSlot] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
    const { width, height } = useWindowDimensions();

    useLayoutEffect(() => {
        if (claimed) claimSplashMark();
    }, [claimed]);

    // Under the splash: centre the mark over the splash's once it's known motion is wanted.
    useEffect(() => {
        if (!claimed || placed || slot === null || reduce !== false) return;
        values.x.setValue(width / 2 - (slot.x + slot.w / 2));
        values.y.setValue(height / 2 - (slot.y + slot.h / 2));
        values.scale.setValue(SPLASH_SIZE / MARK_SIZE);
        placeSplashMark();
    }, [claimed, placed, slot, reduce, values, width, height]);

    useEffect(() => {
        if (!claimed || !gone) return;
        if (reduce !== false || !placed) {
            values.x.setValue(0);
            values.y.setValue(0);
            values.scale.setValue(1);
            values.contents.setValue(1);
            values.form.setValue(1);
            return;
        }
        const to = (value: Animated.Value, toValue: number, duration: number, delay = 0) =>
            Animated.timing(value, {
                toValue,
                duration,
                delay,
                easing: EASE,
                useNativeDriver: true,
            });
        Animated.parallel([
            to(values.x, 0, RISE_MS),
            to(values.y, 0, RISE_MS),
            to(values.scale, 1, RISE_MS),
            to(values.contents, 1, FADE_UP.ms, FADE_UP.contents),
            to(values.form, 1, FADE_UP.ms, FADE_UP.form),
        ]).start();
    }, [claimed, gone, reduce, placed, values]);

    // Reduce Motion: the splash fades over a screen that's already in place.
    useEffect(() => {
        if (claimed && reduce === true) {
            values.contents.setValue(1);
            values.form.setValue(1);
        }
    }, [claimed, reduce, values]);

    return {
        onLayout: (event: LayoutChangeEvent) => {
            const target = event.currentTarget;
            if (typeof target === "number") return;
            target.measureInWindow((x, y, w, h) => setSlot({ x, y, w, h }));
        },
        transform: [{ translateX: values.x }, { translateY: values.y }, { scale: values.scale }],
        contents: values.contents,
        form: values.form,
    };
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    top: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 26,
        paddingBottom: 28,
    },
    mast: { alignSelf: "stretch", marginTop: 18 },
    mastTitle: {
        fontFamily: FONT.serifMedium,
        fontSize: 40,
        lineHeight: 42,
        letterSpacing: -0.4,
        textAlign: "center",
    },
    mastNotes: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
    double: { marginTop: 9 },
    contents: { alignSelf: "stretch", marginTop: 6 },
    contentsRow: {
        flexDirection: "row",
        alignItems: "baseline",
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    numeral: { width: 34 },
    contentsText: { flex: 1, fontFamily: FONT.serif, fontSize: 17, lineHeight: 23.5 },
    form: { paddingHorizontal: 26, paddingBottom: 22 },
    label: { marginBottom: 9 },
    field: { marginHorizontal: 0, height: 50 },
    button: { marginTop: 12 },
    fine: {
        fontFamily: FONT.sans,
        fontSize: 13,
        lineHeight: 19,
        textAlign: "center",
        marginTop: 12,
        marginHorizontal: 8,
    },
    devLine: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderStyle: "dashed" },
    devText: { fontFamily: FONT.sansMedium, fontSize: 13, textAlign: "center" },
    devLink: { fontFamily: FONT.sansSemiBold },
    bar: { flexDirection: "row", alignItems: "center", height: 46, paddingHorizontal: 12 },
    barMiddle: {
        ...StyleSheet.absoluteFill,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    barTitle: { fontFamily: FONT.serifMedium, fontSize: 19 },
    code: { flex: 1, paddingHorizontal: 26 },
    codeRule: { marginBottom: 22 },
    kick: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
    codeTitle: {
        fontFamily: FONT.serifMedium,
        fontSize: 31,
        lineHeight: 34,
        letterSpacing: -0.3,
        marginBottom: 10,
    },
    sentTo: { fontFamily: FONT.sans, fontSize: 15.5, lineHeight: 23 },
    address: { fontFamily: FONT.sansSemiBold },
    change: { fontFamily: FONT.sansMedium },
    boxes: { marginTop: 26 },
    error: {
        fontFamily: FONT.sans,
        fontSize: 14,
        lineHeight: 20,
        marginTop: 14,
        paddingLeft: 11,
        borderLeftWidth: 2,
    },
    resend: {
        fontFamily: FONT.sans,
        fontSize: 14,
        textAlign: "center",
        marginTop: 18,
        fontVariant: ["tabular-nums"],
    },
    resendLink: { fontFamily: FONT.sansSemiBold },
    devCode: { marginTop: 6 },
});
