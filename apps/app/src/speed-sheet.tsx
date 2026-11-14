import { maxSpeed } from "@readaloud/core/plan";
import { formatClock } from "@readaloud/core/timing";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { IconButton } from "./button.tsx";
import { FONT } from "./fonts.ts";
import { wordsPerMinute } from "./playback.ts";
import { usePlanState } from "./plan-status.ts";
import { useReadingPosition } from "./reading-position.ts";
import { updateSettings, useSettings } from "./settings.ts";
import { SheetPage } from "./sheet-page.tsx";
import { snapSpeed, SPEED_MAX, SPEED_STEP, SpeedSlider } from "./speed-slider.tsx";
import { CHROME_SCALE } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

const PRESETS = [1, 1.2, 1.4, 1.6, 1.8, 2, 2.5, 3] as const;

/** 0.5x to 4x in 0.05 steps, with words a minute and how long is left at that speed. */
export function SpeedSheet() {
    const palette = usePalette();
    const settings = useSettings();
    const position = useReadingPosition();
    const plan = usePlanState();
    const limit = plan === null ? SPEED_MAX : maxSpeed(plan);
    const speed = settings.speed;
    const wpm = wordsPerMinute(settings.voiceId);
    const set = (next: number) => {
        if (next > limit + 0.001) {
            router.push("/paywall");
            return;
        }
        updateSettings({ speed: snapSpeed(next, limit) });
    };
    const left = position === null ? null : formatClock((position.msLeft * position.speed) / speed);
    return (
        <SheetPage title="Speed" subtitle="Changes apply right away. The voice keeps its pitch.">
            <Text
                maxFontSizeMultiplier={CHROME_SCALE}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.readout, { color: palette.ink }]}
            >
                {speed.toFixed(2)}
                <Text style={[styles.times, { color: palette.ink3 }]}>×</Text>
            </Text>
            <Text style={[styles.rate, { color: palette.ink3 }]}>
                {Math.round(wpm * speed)} words a minute
                {left === null ? "" : ` · finishes in ${left}`}
            </Text>
            <View style={styles.stepper}>
                <IconButton
                    label="Slower"
                    onPress={() => set(speed - SPEED_STEP)}
                    style={[styles.step, { borderColor: palette.line2 }]}
                >
                    <Text
                        maxFontSizeMultiplier={CHROME_SCALE}
                        style={[styles.sign, { color: palette.ink }]}
                    >
                        −
                    </Text>
                </IconButton>
                <View style={styles.slider}>
                    <SpeedSlider value={speed} max={limit} onChange={set} />
                </View>
                <IconButton
                    label="Faster"
                    onPress={() => set(speed + SPEED_STEP)}
                    style={[styles.step, { borderColor: palette.line2 }]}
                >
                    <Text
                        maxFontSizeMultiplier={CHROME_SCALE}
                        style={[styles.sign, { color: palette.ink }]}
                    >
                        +
                    </Text>
                </IconButton>
            </View>
            <View style={styles.presets}>
                {PRESETS.map((preset) => {
                    const on = Math.abs(speed - preset) < 0.001;
                    return (
                        <Pressable
                            key={preset}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            onPress={() => set(preset)}
                            style={({ pressed }) => [
                                styles.preset,
                                {
                                    borderColor: on ? palette.fill : palette.line2,
                                    backgroundColor: on ? palette.fill : "transparent",
                                    opacity: pressed ? 0.7 : 1,
                                },
                            ]}
                        >
                            <Text
                                maxFontSizeMultiplier={CHROME_SCALE}
                                style={[
                                    styles.presetText,
                                    { color: on ? palette.onAccent : palette.ink },
                                ]}
                            >
                                {preset}×
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
            {limit < SPEED_MAX ? (
                <Text style={[styles.note, { color: palette.ink3 }]}>
                    Your plan goes up to {limit}×. Faster speeds come with a plan.
                </Text>
            ) : null}
        </SheetPage>
    );
}

const styles = StyleSheet.create({
    readout: {
        textAlign: "center",
        fontFamily: FONT.sansMedium,
        fontSize: 52,
        lineHeight: 56,
        letterSpacing: -1.5,
        marginTop: 18,
        marginBottom: 4,
        fontVariant: ["tabular-nums"],
    },
    times: { fontSize: 24 },
    rate: { textAlign: "center", fontFamily: FONT.sans, fontSize: 12, marginBottom: 18 },
    stepper: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 16 },
    step: { borderWidth: 1 },
    sign: { fontFamily: FONT.sans, fontSize: 18 },
    slider: { flex: 1 },
    presets: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18 },
    preset: {
        width: "22.8%",
        flexGrow: 1,
        height: 38,
        borderRadius: 3,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    presetText: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
    note: { fontFamily: FONT.sans, fontSize: 12.5, marginTop: 14, textAlign: "center" },
});
