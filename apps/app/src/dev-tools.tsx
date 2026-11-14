import type { Entitlement, PlanState } from "@readaloud/core/purchases";
import { isServiceError } from "@readaloud/core/service-error";
import type { Voice } from "@readaloud/core/voices";
import { router } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { backend } from "./backend.ts";
import { demoFixtures, type DemoAccount } from "./demo-fixtures.ts";
import { networkFlags, setNetworkFlags, subscribeNetworkFlags } from "./fake-server.ts";
import { FONT } from "./fonts.ts";
import { setStubPlan } from "./purchases-stub.ts";
import { resetToFixtures, signInAsDemo, signOut, useSession } from "./session.ts";
import type { Palette } from "./theme.ts";
import { usePalette } from "./use-palette.ts";

/** Development builds only: accounts, plan state, network conditions and resets. */

const PLANS: PlanState[] = ["free", "trial", "active", "expired"];

function message(error: unknown): string {
    return isServiceError(error) ? error.message : "Something went wrong. Please try again.";
}

function megabytes(bytes: number): string {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function DevTools() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const styles = makeStyles(palette);
    const session = useSession();
    const flags = useSyncExternalStore(subscribeNetworkFlags, networkFlags);
    const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
    const [cache, setCache] = useState<string>("…");
    const [voices, setVoices] = useState<Voice[] | string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(() => {
        backend.purchases.entitlement().then(setEntitlement, () => setEntitlement(null));
        backend.narration.stats().then(
            (stats) => setCache(`${stats.sections} sections, ${megabytes(stats.bytes)}`),
            (caught: unknown) => setCache(message(caught)),
        );
        backend.voices.list().then(setVoices, (caught: unknown) => setVoices(message(caught)));
    }, []);

    useEffect(() => {
        refresh();
        return backend.purchases.onChange(setEntitlement);
    }, [refresh]);

    const run = async (key: string, work: () => Promise<unknown>) => {
        setBusy(key);
        setError(null);
        try {
            await work();
            refresh();
        } catch (caught) {
            setError(message(caught));
        } finally {
            setBusy(null);
        }
    };

    const current = session.status === "signedIn" ? session.email : null;

    return (
        <View style={[styles.page, { paddingTop: insets.top }]}>
            <View style={styles.topbar}>
                <Pressable
                    onPress={() => router.back()}
                    style={styles.close}
                    accessibilityRole="button"
                >
                    <Text style={styles.link}>Done</Text>
                </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
                <View style={styles.mast}>
                    <Text style={styles.mastTitle}>Developer tools</Text>
                    <Text style={styles.mastNote}>development builds only</Text>
                </View>
                {error !== null && <Text style={styles.error}>{error}</Text>}

                <Text style={styles.label}>Account</Text>
                <View style={styles.group}>
                    {(demoFixtures?.accounts ?? []).map((account: DemoAccount) => (
                        <Row
                            key={account.key}
                            styles={styles}
                            title={account.name ?? "New reader"}
                            detail={account.email}
                            on={current === account.email}
                            busy={busy === account.key}
                            onPress={() => run(account.key, () => signInAsDemo(account.key))}
                        />
                    ))}
                    <Row
                        styles={styles}
                        title="Sign out"
                        detail={current ?? "Signed out"}
                        busy={busy === "out"}
                        onPress={() => run("out", signOut)}
                    />
                </View>

                <Text style={styles.label}>Plan</Text>
                <View style={styles.group}>
                    <Text style={styles.detail}>
                        {backend.purchases.kind === "stub"
                            ? `Now: ${entitlement?.state ?? "unknown"}`
                            : "RevenueCat owns the plan while its key is set."}
                    </Text>
                    {backend.purchases.kind === "stub" && (
                        <View style={styles.chips}>
                            {PLANS.map((plan) => {
                                const on = entitlement?.state === plan;
                                return (
                                    <Pressable
                                        key={plan}
                                        onPress={() => run(`plan:${plan}`, () => setStubPlan(plan))}
                                        style={[
                                            styles.chip,
                                            on && {
                                                backgroundColor: palette.fill,
                                                borderColor: palette.fill,
                                            },
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: on }}
                                    >
                                        <Text
                                            style={[
                                                styles.chipText,
                                                on && { color: palette.onAccent },
                                            ]}
                                        >
                                            {plan}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    )}
                </View>

                <Text style={styles.label}>Network</Text>
                <View style={styles.group}>
                    <SwitchRow
                        styles={styles}
                        palette={palette}
                        title="Simulate offline"
                        value={flags.offline}
                        onChange={(offline) => setNetworkFlags({ offline })}
                    />
                    <SwitchRow
                        styles={styles}
                        palette={palette}
                        title="Slow network"
                        value={flags.slow}
                        onChange={(slow) => setNetworkFlags({ slow })}
                    />
                </View>

                <Text style={styles.label}>Data</Text>
                <View style={styles.group}>
                    <Row
                        styles={styles}
                        title="Clear narration cache"
                        detail={cache}
                        busy={busy === "cache"}
                        onPress={() => run("cache", () => backend.narration.clear())}
                    />
                    <Row
                        styles={styles}
                        title="Reset to fixtures"
                        detail="Deletes both databases and saved papers, then signs in again"
                        busy={busy === "reset"}
                        onPress={() => run("reset", resetToFixtures)}
                    />
                    <Row
                        styles={styles}
                        title="Narration check"
                        detail="Renders and plays a sample with the best English voice"
                        busy={false}
                        onPress={async () => router.push("/dev/narrate")}
                    />
                    <Row
                        styles={styles}
                        title="Merge checks"
                        detail="Narrates a paper, adds one from arXiv, shows the plan's limits"
                        busy={false}
                        onPress={async () => router.push("/dev/checks")}
                    />
                </View>

                <Text style={styles.label}>Voices</Text>
                <View style={styles.group}>
                    {typeof voices === "string" || voices === null ? (
                        <Text style={styles.detail}>{voices ?? "…"}</Text>
                    ) : (
                        voices.map((voice) => (
                            <View key={voice.id} style={styles.row}>
                                <View style={styles.rowText}>
                                    <Text style={styles.rowTitle}>{voice.name}</Text>
                                    <Text style={styles.detail}>
                                        {voice.available
                                            ? `${voice.accent} · ${voice.quality} · ${voice.engineVoiceId ?? ""}`
                                            : "No voice installed"}
                                    </Text>
                                </View>
                            </View>
                        ))
                    )}
                </View>
            </ScrollView>
        </View>
    );
}

type Styles = ReturnType<typeof makeStyles>;

function Row(props: {
    styles: Styles;
    title: string;
    detail: string;
    on?: boolean;
    busy: boolean;
    onPress: () => Promise<void>;
}) {
    const { styles } = props;
    return (
        <Pressable
            onPress={() => {
                props.onPress().catch(() => undefined);
            }}
            style={styles.row}
            accessibilityRole="button"
            accessibilityState={{ selected: props.on ?? false }}
        >
            <View style={styles.rowText}>
                <Text style={styles.rowTitle}>
                    {props.title}
                    {props.on ? " · signed in" : ""}
                </Text>
                <Text style={styles.detail}>{props.detail}</Text>
            </View>
            {props.busy && <ActivityIndicator />}
        </Pressable>
    );
}

function SwitchRow(props: {
    styles: Styles;
    palette: Palette;
    title: string;
    value: boolean;
    onChange: (value: boolean) => void;
}) {
    return (
        <View style={props.styles.row}>
            <View style={props.styles.rowText}>
                <Text style={props.styles.rowTitle}>{props.title}</Text>
            </View>
            <Switch
                value={props.value}
                onValueChange={props.onChange}
                trackColor={{ true: props.palette.fill, false: props.palette.line2 }}
                accessibilityLabel={props.title}
            />
        </View>
    );
}

function makeStyles(palette: Palette) {
    return StyleSheet.create({
        page: { flex: 1, backgroundColor: palette.bg },
        topbar: {
            flexDirection: "row",
            justifyContent: "flex-end",
            paddingHorizontal: 12,
            minHeight: 44,
        },
        close: { height: 40, justifyContent: "center", paddingHorizontal: 10 },
        link: { fontFamily: FONT.sansMedium, fontSize: 15, color: palette.accent },
        mast: {
            marginHorizontal: 22,
            alignItems: "center",
            paddingBottom: 10,
            borderBottomWidth: 3,
            borderBottomColor: palette.rule,
        },
        mastTitle: {
            fontFamily: FONT.serifMedium,
            fontSize: 30,
            lineHeight: 32,
            color: palette.ink,
        },
        mastNote: {
            fontFamily: FONT.serifMedium,
            fontSize: 12.5,
            color: palette.ink2,
            marginTop: 6,
            fontVariant: ["small-caps"],
        },
        error: {
            fontFamily: FONT.sans,
            fontSize: 13.5,
            color: palette.ink,
            marginHorizontal: 22,
            marginTop: 14,
            paddingLeft: 10,
            borderLeftWidth: 2,
            borderLeftColor: palette.accent,
        },
        label: {
            fontFamily: FONT.sansMedium,
            fontSize: 11.5,
            letterSpacing: 0.7,
            textTransform: "uppercase",
            color: palette.ink3,
            marginHorizontal: 22,
            marginTop: 26,
            marginBottom: 8,
        },
        group: { paddingHorizontal: 22 },
        row: {
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingVertical: 12,
            borderTopWidth: 1,
            borderTopColor: palette.line,
        },
        rowText: { flex: 1, minWidth: 0 },
        rowTitle: { fontFamily: FONT.sansMedium, fontSize: 15, color: palette.ink },
        detail: { fontFamily: FONT.sans, fontSize: 12.5, color: palette.ink3, marginTop: 1 },
        chips: { flexDirection: "row", gap: 8, marginTop: 10 },
        chip: {
            height: 32,
            paddingHorizontal: 12,
            borderRadius: 3,
            borderWidth: 1,
            borderColor: palette.line2,
            justifyContent: "center",
        },
        chipText: { fontFamily: FONT.sansMedium, fontSize: 13.5, color: palette.ink },
    });
}
