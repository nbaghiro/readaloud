import type { IngestJob, IngestStep } from "@readaloud/core/ingest";
import { jobFraction } from "@readaloud/core/job-progress";
import { useEffect, useLayoutEffect, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { FONT } from "./fonts.ts";
import { EASE, useDuration, useReduceMotion } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

function seconds(ms: number): string {
    return `${(ms / 1000).toFixed(1)}s`;
}

/** The progress rule and the named steps, each with its time once done, as the design draws. */
export function JobSteps({ job }: { job: IngestJob }) {
    const palette = usePalette();
    const duration = useDuration(400);
    const target = jobFraction(job);
    // Started in the same commit as the ticks and run on the native driver, so the rule keeps up
    // while JavaScript is busy parsing the paper.
    const [scale] = useState(() => new Animated.Value(target));
    useLayoutEffect(() => {
        Animated.timing(scale, {
            toValue: target,
            duration,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [target, duration, scale]);

    return (
        <>
            <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
                style={[styles.track, { backgroundColor: palette.line }]}
            >
                <Animated.View
                    style={[
                        styles.fill,
                        {
                            backgroundColor: palette.accent,
                            transform: [{ scaleX: scale }],
                        },
                    ]}
                />
            </View>
            <View style={styles.steps}>
                {job.steps.map((step, i) => (
                    <StepRow key={step.id} step={step} first={i === 0} />
                ))}
            </View>
        </>
    );
}

function StepRow({ step, first }: { step: IngestStep; first: boolean }) {
    const palette = usePalette();
    const reduce = useReduceMotion();
    const [blink, setBlink] = useState(true);
    const current = step.state === "running";
    useEffect(() => {
        if (!current || reduce) return;
        const timer = setInterval(() => setBlink((on) => !on), 500);
        return () => clearInterval(timer);
    }, [current, reduce]);

    const mark =
        step.state === "done"
            ? "✓"
            : step.state === "running"
              ? "▸"
              : step.state === "failed"
                ? "×"
                : "·";
    const active = step.state === "done" || step.state === "running";
    return (
        <View
            accessibilityLabel={`${step.label}, ${step.state === "done" ? "done" : step.state}`}
            style={[styles.step, !first && { borderTopWidth: 1, borderTopColor: palette.line }]}
        >
            <Text
                style={[
                    styles.mark,
                    {
                        color: active ? palette.accent : palette.ink3,
                        opacity: current && !reduce && !blink ? 0 : 1,
                    },
                ]}
            >
                {mark}
            </Text>
            <Text style={[styles.label, { color: active ? palette.ink : palette.ink3 }]}>
                {step.label}
            </Text>
            <Text style={[styles.time, { color: palette.ink3 }]}>
                {step.state === "done" && step.ms !== null ? seconds(step.ms) : ""}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    track: { marginTop: 22, marginHorizontal: 22, height: 3, borderRadius: 2, overflow: "hidden" },
    fill: { width: "100%", height: "100%", transformOrigin: "left" },
    steps: { marginTop: 22, marginHorizontal: 22 },
    step: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
    mark: { width: 26, fontFamily: FONT.sans, fontSize: 12 },
    label: { flex: 1, fontFamily: FONT.sans, fontSize: 15 },
    time: { fontFamily: FONT.sans, fontSize: 11.5, fontVariant: ["tabular-nums"] },
});
