import {
    effectiveState,
    FREE_DOCUMENT_LIMIT,
    TRIAL_DAYS,
    trialTimeline,
} from "@readaloud/core/plan";
import type { Entitlement, Offer } from "@readaloud/core/purchases";
import { isServiceError } from "@readaloud/core/service-error";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { backend } from "./backend.ts";
import { BRAND } from "./brand.ts";
import { Button, IconButton } from "./button.tsx";
import { FONT } from "./fonts.ts";
import { planLine, restorePurchases, useEntitlement } from "./plan-status.ts";
import { Radio } from "./radio.tsx";
import { updateSettings, readSettings } from "./settings.ts";
import { scheduleTrialReminder } from "./trial-reminder.ts";
import { usePalette } from "./use-palette.ts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(at: number): string {
    const date = new Date(at);
    return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

const RENEWAL_TERMS =
    "The plan renews automatically at the price shown until you cancel. Cancel at least a day before it renews in your App Store account settings.";
const TRIAL_TERMS = `After the free trial, the plan renews automatically at the price shown until you cancel. Cancel at least a day before it renews in your App Store account settings.`;

const FULL_ACCESS = "Unlimited documents, every voice, speeds up to 4× and offline listening.";

/**
 * "trial" offers the free trial; "plans" is a first visit when the chosen plan has no trial for
 * this Apple ID; "buy" comes after a trial has ended.
 */
type Mode = "trial" | "plans" | "buy" | "subscribed";

function modeFor(entitlement: Entitlement | null, offer: Offer | undefined, now: number): Mode {
    const state = entitlement === null ? "free" : effectiveState(entitlement, now);
    if (state === "trial" || state === "active") return "subscribed";
    if (entitlement !== null && entitlement.trialStartedAt !== null) return "buy";
    // Until the offers arrive the trial is assumed; the store's answer then decides.
    if (offer !== undefined && offer.trialDays === null) return "plans";
    return "trial";
}

/**
 * The plans, from the end of onboarding and from Settings. A first visit offers the 7 day trial
 * with its dated timeline; after a trial it offers the plans; with a plan it says what's active.
 * Closing it either way finishes onboarding.
 */
export function Paywall() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    const entitlement = useEntitlement();
    const [offers, setOffers] = useState<Offer[]>([]);
    const [chosen, setChosen] = useState<Offer["period"]>("year");
    const [busy, setBusy] = useState<"buy" | "restore" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [now] = useState(() => Date.now());
    const offer = offers.find((candidate) => candidate.period === chosen);
    const mode = modeFor(entitlement, offer, now);
    const trialDays = offer?.trialDays ?? TRIAL_DAYS;

    useEffect(() => {
        let live = true;
        backend.purchases.offers().then(
            (list) => {
                if (live) setOffers(list);
            },
            (caught: unknown) => {
                if (live) setError(message(caught));
            },
        );
        return () => {
            live = false;
        };
    }, []);

    const close = () => {
        if (!readSettings().onboarded) {
            updateSettings({ onboarded: true });
            router.replace("/");
            return;
        }
        if (router.canGoBack()) router.back();
        else router.replace("/");
    };

    const buy = async () => {
        const picked = offers.find((candidate) => candidate.period === chosen);
        if (picked === undefined) return;
        setBusy("buy");
        setError(null);
        try {
            const next = await backend.purchases.buy(picked.id);
            const state = effectiveState(next, Date.now());
            if (state === "trial" && next.trialStartedAt !== null) {
                await scheduleTrialReminder(next.trialStartedAt).catch(() => undefined);
            }
            if (state === "trial" || state === "active") close();
        } catch (caught) {
            setError(message(caught));
        } finally {
            setBusy(null);
        }
    };

    const restore = async () => {
        setBusy("restore");
        setError(null);
        try {
            await restorePurchases();
        } catch (caught) {
            setError(message(caught));
        } finally {
            setBusy(null);
        }
    };

    const timelineStart =
        mode === "subscribed"
            ? (entitlement?.trialStartedAt ?? null)
            : mode === "trial"
              ? now
              : null;
    const timeline =
        timelineStart === null
            ? null
            : trialTimeline(timelineStart, mode === "trial" ? trialDays : TRIAL_DAYS);
    const showTimeline = timeline !== null && (mode === "trial" || entitlement?.state === "trial");

    const title =
        mode === "trial"
            ? `Try everything free for ${trialDays}\u00a0days`
            : mode === "buy" || mode === "plans"
              ? "Choose a plan"
              : "You have full access";
    const lead =
        mode === "subscribed"
            ? `${planLine(entitlement)}. ${FULL_ACCESS}`
            : mode === "buy"
              ? `Your free trial has ended. Papers already in your library stay open. A plan adds unlimited documents, every voice and speeds up to 4×.`
              : FULL_ACCESS;

    const STEP_TEXT = {
        start:
            mode === "trial"
                ? { title: "Today", note: "Full access starts. You won't be charged." }
                : { title: "Trial started", note: "Full access. You haven't been charged." },
        reminder: { title: "Reminder", note: "A notification before the trial ends." },
        renewal: { title: "Plan starts", note: "Unless you cancel before then." },
    } as const;

    // At accessibility text sizes the buttons and links scroll with the page instead of covering it.
    const inlineFoot = fontScale > 1.5;
    const foot = (
        <View style={[styles.foot, { paddingBottom: inlineFoot ? 16 : insets.bottom + 6 }]}>
            {mode === "subscribed" ? (
                <Button label="Done" onPress={close} />
            ) : (
                <>
                    <Button
                        label={
                            mode === "trial"
                                ? "Start free trial"
                                : chosen === "year"
                                  ? "Start the yearly plan"
                                  : "Start the monthly plan"
                        }
                        busy={busy === "buy"}
                        disabled={busy !== null || offers.length === 0}
                        onPress={() => {
                            buy().catch(() => undefined);
                        }}
                    />
                    <Button
                        kind="ghost"
                        label={
                            mode === "trial" || mode === "plans"
                                ? `Continue with ${FREE_DOCUMENT_LIMIT} free documents`
                                : "Not now"
                        }
                        onPress={close}
                    />
                </>
            )}
            <View style={styles.links}>
                <FootLink
                    label={busy === "restore" ? "Restoring…" : "Restore purchase"}
                    onPress={() => {
                        if (busy === null) restore().catch(() => undefined);
                    }}
                />
                <Text style={[styles.linkText, { color: palette.ink3 }]}> · </Text>
                <FootLink label="Terms" onPress={() => openPage(BRAND.termsUrl)} />
                <Text style={[styles.linkText, { color: palette.ink3 }]}> · </Text>
                <FootLink label="Privacy" onPress={() => openPage(BRAND.privacyUrl)} />
            </View>
        </View>
    );

    return (
        <View style={[styles.page, { backgroundColor: palette.bg }]}>
            <View style={styles.topbar}>
                <IconButton icon="x" label="Close" onPress={close} />
            </View>
            <ScrollView contentContainerStyle={styles.body}>
                <Text
                    accessibilityRole="header"
                    maxFontSizeMultiplier={2}
                    style={[styles.heading, { color: palette.ink }]}
                >
                    {title}
                </Text>
                <Text style={[styles.lead, { color: palette.ink2 }]}>{lead}</Text>

                {showTimeline && timeline !== null ? (
                    <View style={styles.timeline}>
                        {timeline.map((step, i) => (
                            <View
                                key={step.kind}
                                style={[
                                    styles.step,
                                    i > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                                ]}
                            >
                                <Text style={[styles.day, { color: palette.accent }]}>
                                    Day {step.day}
                                </Text>
                                <View style={styles.stepText}>
                                    <Text style={[styles.stepTitle, { color: palette.ink }]}>
                                        {STEP_TEXT[step.kind].title}
                                        <Text style={[styles.stepDate, { color: palette.ink3 }]}>
                                            {" · "}
                                            {shortDate(step.at)}
                                        </Text>
                                    </Text>
                                    <Text style={[styles.stepNote, { color: palette.ink3 }]}>
                                        {STEP_TEXT[step.kind].note}
                                    </Text>
                                </View>
                            </View>
                        ))}
                    </View>
                ) : null}

                {mode !== "subscribed" ? (
                    <>
                        <View style={styles.plans}>
                            {offers.map((offer) => (
                                <PlanOption
                                    key={offer.id}
                                    offer={offer}
                                    trial={mode === "trial"}
                                    on={offer.period === chosen}
                                    onPress={() => setChosen(offer.period)}
                                />
                            ))}
                        </View>
                        <Text style={[styles.terms, { color: palette.ink3 }]}>
                            {mode === "trial" ? TRIAL_TERMS : RENEWAL_TERMS}
                        </Text>
                    </>
                ) : null}

                {error !== null ? (
                    <Text
                        accessibilityRole="alert"
                        style={[
                            styles.error,
                            { color: palette.ink, borderLeftColor: palette.accent },
                        ]}
                    >
                        {error}
                    </Text>
                ) : null}
                {inlineFoot ? foot : null}
            </ScrollView>

            {inlineFoot ? null : foot}
        </View>
    );
}

function openPage(url: string): void {
    WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

function message(error: unknown): string {
    return isServiceError(error) ? error.message : "Something went wrong. Please try again.";
}

function FootLink({ label, onPress }: { label: string; onPress: () => void }) {
    const palette = usePalette();
    return (
        <Pressable accessibilityRole="link" onPress={onPress} style={styles.link}>
            <Text style={[styles.linkText, { color: palette.ink3 }]}>{label}</Text>
        </Pressable>
    );
}

function PlanOption({
    offer,
    trial,
    on,
    onPress,
}: {
    offer: Offer;
    trial: boolean;
    on: boolean;
    onPress: () => void;
}) {
    const palette = usePalette();
    const yearly = offer.period === "year";
    const days = offer.trialDays;
    const note =
        trial && days !== null
            ? yearly
                ? `${days} days free, then billed once a year`
                : `${days} days free, then monthly`
            : yearly
              ? "Billed once a year"
              : "Billed monthly";
    return (
        <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={onPress}
            style={[
                styles.plan,
                on
                    ? { borderColor: palette.accent, backgroundColor: palette.wash }
                    : { borderColor: palette.line2 },
            ]}
        >
            <Radio on={on} />
            <View style={styles.planText}>
                <View style={styles.planTitleRow}>
                    <Text style={[styles.planTitle, { color: palette.ink }]}>
                        {yearly ? "Yearly" : "Monthly"}
                    </Text>
                    {offer.placeholder && yearly ? (
                        <Text
                            style={[
                                styles.tag,
                                { color: palette.ink3, borderColor: palette.line2 },
                            ]}
                        >
                            PLACEHOLDER
                        </Text>
                    ) : null}
                </View>
                <Text style={[styles.planNote, { color: palette.ink3 }]}>{note}</Text>
            </View>
            <View style={styles.price}>
                <Text style={[styles.priceText, { color: palette.ink }]}>{offer.price}</Text>
                <Text style={[styles.perMonth, { color: palette.ink3 }]}>
                    {offer.pricePerMonth ?? "a month"}
                </Text>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    topbar: {
        flexDirection: "row",
        justifyContent: "flex-end",
        alignItems: "center",
        minHeight: 50,
        paddingTop: 4,
        paddingBottom: 8,
        paddingHorizontal: 12,
    },
    body: { paddingBottom: 16 },
    heading: {
        fontFamily: FONT.serifMedium,
        fontSize: 32,
        lineHeight: 36,
        letterSpacing: -0.3,
        marginTop: 4,
        marginHorizontal: 22,
        marginBottom: 10,
    },
    lead: { fontFamily: FONT.sans, fontSize: 15.5, lineHeight: 23, marginHorizontal: 22 },
    timeline: { marginTop: 22, marginHorizontal: 22 },
    step: { flexDirection: "row", paddingVertical: 8 },
    day: {
        width: 58,
        fontFamily: FONT.sansMedium,
        fontSize: 12,
        lineHeight: 19,
        letterSpacing: 0.5,
        textTransform: "uppercase",
    },
    stepText: { flex: 1 },
    stepTitle: { fontFamily: FONT.sansMedium, fontSize: 14.5, lineHeight: 19 },
    stepDate: { fontFamily: FONT.sans },
    stepNote: { fontFamily: FONT.sans, fontSize: 13, lineHeight: 18 },
    plans: { gap: 10, marginTop: 18, marginHorizontal: 22 },
    plan: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 4,
        borderWidth: 1.5,
    },
    planText: { flex: 1 },
    planTitleRow: { flexDirection: "row", alignItems: "center" },
    planTitle: { fontFamily: FONT.sansSemiBold, fontSize: 15.5 },
    tag: {
        fontFamily: FONT.sansMedium,
        fontSize: 10.5,
        letterSpacing: 0.4,
        borderWidth: 1,
        borderRadius: 5,
        paddingHorizontal: 6,
        paddingVertical: 1,
        marginLeft: 6,
        overflow: "hidden",
    },
    planNote: { fontFamily: FONT.sans, fontSize: 13, lineHeight: 18 },
    price: { alignItems: "flex-end" },
    priceText: { fontFamily: FONT.sansMedium, fontSize: 15 },
    perMonth: { fontFamily: FONT.sans, fontSize: 11.5 },
    terms: {
        fontFamily: FONT.sans,
        fontSize: 12,
        lineHeight: 17,
        marginTop: 12,
        marginHorizontal: 22,
    },
    error: {
        fontFamily: FONT.sans,
        fontSize: 13.5,
        lineHeight: 19,
        marginTop: 12,
        marginHorizontal: 22,
        paddingLeft: 10,
        borderLeftWidth: 2,
    },
    foot: { paddingTop: 12, paddingHorizontal: 22, gap: 4 },
    links: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
    },
    link: { minHeight: 44, justifyContent: "center" },
    linkText: { fontFamily: FONT.sans, fontSize: 12 },
});
