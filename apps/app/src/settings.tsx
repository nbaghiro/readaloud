import type { ReadingSettings } from "@readaloud/core/library-sync";
import { isServiceError } from "@readaloud/core/service-error";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { backend } from "./backend.ts";
import { BRAND } from "./brand.ts";
import { IconButton } from "./button.tsx";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { confirm, notice } from "./native-prompts.ts";
import { Onboarding } from "./onboarding.tsx";
import { Group, OptionRow } from "./option-row.tsx";
import { planLine, restorePurchases, useEntitlement } from "./plan-status.ts";
import { Radio } from "./radio.tsx";
import { READING_FONTS, readingSize, SIZE_RANGE } from "./reading-fonts.ts";
import { ReadingSample } from "./reading-sample.tsx";
import { SectionLabel } from "./section-label.tsx";
import { Segmented } from "./segmented.tsx";
import { deleteAccount, signOut, useSession } from "./session.ts";
import { updateSettings, useSettings } from "./settings.ts";
import { SKIP_ROWS } from "./skip-rows.ts";
import { StatusBackdrop } from "./status-backdrop.tsx";
import { Toast, useToast } from "./toast.tsx";
import { Toggle } from "./toggle.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";
import { useVoiceChoices, voiceNamed } from "./voice-choices.ts";

const LINE_SPACING = [
    { value: "tight", label: "Tight" },
    { value: "normal", label: "Normal" },
    { value: "loose", label: "Loose" },
] as const;

const HIGHLIGHT = [
    { value: "word", label: "Word" },
    { value: "sentence", label: "Sentence" },
    { value: "off", label: "Off" },
] as const;

const THEME = [
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "system", label: "Auto" },
] as const;

function message(error: unknown): string {
    return isServiceError(error) ? error.message : "Something went wrong. Please try again.";
}

/**
 * Reading font and text, appearance, skipping, maths and code, listening defaults, the plan and
 * the account. Every change is saved to the account's settings straight away.
 */
export function Settings() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const settings = useSettings();
    const session = useSession();
    const entitlement = useEntitlement();
    const voices = useVoiceChoices();
    const toast = useToast();
    const [replaying, setReplaying] = useState(false);
    const [busy, setBusy] = useState<"restore" | "out" | "delete" | null>(null);
    const voice = voiceNamed(voices, settings.voiceId);
    const size = readingSize(settings);
    const email = session.status === "signedIn" ? session.email : "";

    const set = (patch: Partial<ReadingSettings>) => updateSettings(patch);

    const run = async (key: "restore" | "out" | "delete", work: () => Promise<void>) => {
        setBusy(key);
        try {
            await work();
        } catch (error) {
            toast.show(message(error));
        } finally {
            setBusy(null);
        }
    };

    const openLink = (url: string) => {
        Linking.openURL(url).catch(() => toast.show("The page couldn't be opened."));
    };

    const askSignOut = async () => {
        const ok = await confirm(
            "Sign out?",
            "You can sign in again on this iPhone to get your library back.",
            "Sign out",
            false,
        );
        if (!ok) return;
        await run("out", async () => {
            if ((await signOut()) === "signedOut") return;
            const anyway = await confirm(
                "Some changes haven't been sent",
                "Your latest notes, progress or folder changes couldn't be sent, so signing out now would remove them from this iPhone. Check your connection and sign out again, or sign out anyway and lose them.",
                "Sign out anyway",
            );
            if (anyway) await signOut({ discard: true });
        });
    };

    const askDelete = async () => {
        const ok = await confirm(
            "Delete your account?",
            "This deletes your library, notes and settings for good. A subscription isn't cancelled by this; cancel it in your App Store account.",
            "Delete account",
        );
        if (ok) await run("delete", deleteAccount);
    };

    return (
        <View style={styles.flex}>
            <ScrollView
                style={{ backgroundColor: palette.bg }}
                contentContainerStyle={{ paddingTop: insets.top + 50, paddingBottom: 16 }}
            >
                <Display>Settings</Display>

                <SectionLabel title="Reading font" />
                <Group>
                    <View
                        style={[
                            styles.preview,
                            { borderTopColor: palette.line, borderBottomColor: palette.line },
                        ]}
                    >
                        <ReadingSample settings={settings} size={size} />
                    </View>
                    {READING_FONTS.map((font, i) => {
                        const on = settings.font === font.id;
                        return (
                            <Pressable
                                key={font.id}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: on }}
                                onPress={() => {
                                    if (font.regular === null) {
                                        toast.show(`${font.name} isn't available yet.`);
                                        return;
                                    }
                                    set({ font: font.id });
                                }}
                                style={({ pressed }) => [
                                    styles.fontRow,
                                    i > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                                    { opacity: pressed ? 0.6 : 1 },
                                ]}
                            >
                                <View style={styles.fontText}>
                                    <Text
                                        style={[
                                            styles.fontName,
                                            {
                                                color:
                                                    font.regular === null
                                                        ? palette.ink3
                                                        : palette.ink,
                                                fontFamily: font.regular ?? FONT.sans,
                                            },
                                        ]}
                                    >
                                        {font.name}
                                    </Text>
                                    <Text style={[styles.fontNote, { color: palette.ink3 }]}>
                                        {font.note}
                                    </Text>
                                </View>
                                <Radio on={on} />
                            </Pressable>
                        );
                    })}
                </Group>

                <SectionLabel title="Text" />
                <Group>
                    <OptionRow
                        first
                        title="Text size"
                        trailing={
                            <View style={styles.stepper}>
                                <IconButton
                                    label="Smaller"
                                    disabled={settings.sizeDelta <= SIZE_RANGE.min}
                                    onPress={() => set({ sizeDelta: settings.sizeDelta - 1 })}
                                >
                                    <Text style={[styles.stepGlyph, { color: palette.ink }]}>
                                        −
                                    </Text>
                                </IconButton>
                                <Text style={[styles.sizeValue, { color: palette.ink }]}>
                                    {size}
                                </Text>
                                <IconButton
                                    label="Larger"
                                    disabled={settings.sizeDelta >= SIZE_RANGE.max}
                                    onPress={() => set({ sizeDelta: settings.sizeDelta + 1 })}
                                >
                                    <Text style={[styles.stepGlyph, { color: palette.ink }]}>
                                        +
                                    </Text>
                                </IconButton>
                            </View>
                        }
                    />
                    <OptionRow
                        title="Line spacing"
                        trailing={
                            <Segmented
                                options={LINE_SPACING}
                                value={settings.lineSpacing}
                                onChange={(lineSpacing) => set({ lineSpacing })}
                            />
                        }
                    />
                    <OptionRow
                        title="Highlight"
                        note="What follows the voice"
                        trailing={
                            <Segmented
                                options={HIGHLIGHT}
                                value={settings.highlight}
                                onChange={(highlight) => set({ highlight })}
                            />
                        }
                    />
                </Group>

                <SectionLabel title="Appearance" />
                <Group>
                    <OptionRow
                        first
                        title="Theme"
                        note="Dark is easier at night"
                        trailing={
                            <Segmented
                                options={THEME}
                                value={settings.theme}
                                onChange={(theme) => set({ theme })}
                            />
                        }
                    />
                </Group>

                <SectionLabel title="Skip while reading" />
                <Group>
                    {SKIP_ROWS.map((row, i) => (
                        <OptionRow
                            key={row.key}
                            first={i === 0}
                            title={row.title}
                            note={row.note}
                            trailing={<Toggle on={settings.skip[row.key]} />}
                            onPress={() =>
                                set({
                                    skip: { ...settings.skip, [row.key]: !settings.skip[row.key] },
                                })
                            }
                        />
                    ))}
                </Group>

                <SectionLabel title="Maths and code" />
                <Group>
                    <OptionRow
                        first
                        title="Equations"
                        note="Read in words, such as “softmax of Q K transpose”"
                        leading={<Icon name="sigma" color={palette.ink} size={ICON_SIZE.small} />}
                    />
                    <OptionRow
                        title="Code and algorithms"
                        note="Announced by name and length, not read line by line"
                        leading={<Icon name="code" color={palette.ink} size={ICON_SIZE.small} />}
                    />
                </Group>

                <SectionLabel title="Listening" />
                <Group>
                    <OptionRow
                        first
                        title="Voice"
                        trailing={
                            <Text style={[styles.value, { color: palette.ink3 }]}>
                                {voice.name} · {voice.locale}
                            </Text>
                        }
                        chevron
                        onPress={() => router.push("/sheet/voice")}
                    />
                    <OptionRow
                        title="Speed"
                        trailing={
                            <Text style={[styles.value, styles.figures, { color: palette.ink3 }]}>
                                {settings.speed.toFixed(2)}×
                            </Text>
                        }
                        chevron
                        onPress={() => router.push("/sheet/speed")}
                    />
                    <OptionRow
                        title="Replay the introduction"
                        chevron
                        onPress={() => setReplaying(true)}
                    />
                </Group>

                <SectionLabel title="Account" />
                <Group>
                    <OptionRow
                        first
                        title="Plan"
                        note={planLine(entitlement)}
                        chevron
                        onPress={() => router.push("/paywall")}
                    />
                    <OptionRow
                        title={busy === "restore" ? "Restoring…" : "Restore purchase"}
                        onPress={() => {
                            if (busy === null)
                                run("restore", restorePurchases).catch(() => undefined);
                        }}
                    />
                    <OptionRow
                        title="Cancel any time"
                        note="Subscriptions are managed in your App Store account. This row links straight to it."
                        chevron
                        onPress={() => {
                            Linking.openURL(backend.purchases.manageUrl()).catch(() =>
                                toast.show("The App Store couldn't be opened."),
                            );
                        }}
                    />
                    <OptionRow
                        title="Report a mispronounced word"
                        trailing={<Icon name="flag" color={palette.ink} size={ICON_SIZE.small} />}
                        onPress={() =>
                            notice(
                                "Not available yet",
                                "Reporting a word isn't available in this version yet. Until it is, you can switch the voice or turn on the word highlight to follow along.",
                            )
                        }
                    />
                    <OptionRow title="Privacy" chevron onPress={() => openLink(BRAND.privacyUrl)} />
                    <OptionRow title="Terms" chevron onPress={() => openLink(BRAND.termsUrl)} />
                    <OptionRow
                        title="Your account"
                        note={email}
                        chevron
                        onPress={() => router.push("/sheet/account")}
                    />
                    <OptionRow
                        title={busy === "out" ? "Signing out…" : "Sign out"}
                        onPress={() => {
                            if (busy === null) askSignOut().catch(() => undefined);
                        }}
                    />
                    <OptionRow
                        title={busy === "delete" ? "Deleting…" : "Delete account"}
                        note="Deletes your library, notes and settings"
                        onPress={() => {
                            if (busy === null) askDelete().catch(() => undefined);
                        }}
                    />
                </Group>

                {__DEV__ ? (
                    <>
                        <SectionLabel title="Development" />
                        <Group>
                            <OptionRow
                                first
                                title="Developer tools"
                                note="Demo accounts, plan state, network and resets"
                                chevron
                                onPress={() => router.push("/dev")}
                            />
                        </Group>
                    </>
                ) : null}
            </ScrollView>
            <StatusBackdrop />
            <Toast state={toast} bottom={24} />
            <Modal
                visible={replaying}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setReplaying(false)}
            >
                <Onboarding replay onClose={() => setReplaying(false)} />
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    preview: { borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 10, marginTop: 4 },
    fontRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
    fontText: { flex: 1, minWidth: 0 },
    fontName: { fontSize: 17 },
    fontNote: { fontFamily: FONT.sans, fontSize: 12, marginTop: 1 },
    stepper: { flexDirection: "row", alignItems: "center" },
    stepGlyph: { fontFamily: FONT.sans, fontSize: 18 },
    sizeValue: {
        width: 40,
        textAlign: "center",
        fontFamily: FONT.sans,
        fontSize: 15,
        fontVariant: ["tabular-nums"],
    },
    value: { fontFamily: FONT.sans, fontSize: 13 },
    figures: { fontVariant: ["tabular-nums"] },
});
