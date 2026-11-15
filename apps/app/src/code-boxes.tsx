import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { FONT } from "./fonts.ts";
import { useReduceMotion } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

/**
 * The sign-in code as six drawn boxes over one hidden field. The field is a real one-time-code
 * field, so iOS offers the code from Mail and Messages, and pasting works. The box the next digit
 * goes into is ink blue with a caret; after a wrong code every box is ruled in ink.
 */
export function CodeBoxes({
    value,
    length,
    error,
    onChange,
}: {
    value: string;
    length: number;
    error: boolean;
    onChange: (text: string) => void;
}) {
    const palette = usePalette();
    const reduce = useReduceMotion();
    const [focused, setFocused] = useState(true);
    const [blink, setBlink] = useState(true);
    const active = focused && !error ? Math.min(value.length, length - 1) : -1;
    const typing = active >= 0 && value.length < length;
    useEffect(() => {
        if (!typing || reduce) return;
        const timer = setInterval(() => setBlink((on) => !on), 530);
        return () => clearInterval(timer);
    }, [typing, reduce]);

    const half = Math.ceil(length / 2);
    return (
        <View style={styles.row}>
            {Array.from({ length }, (_, i) => {
                const on = i === active;
                return (
                    <View
                        key={i}
                        style={[
                            styles.box,
                            i === half && styles.gap,
                            {
                                backgroundColor: palette.surface,
                                borderColor: error
                                    ? palette.ink
                                    : on
                                      ? palette.accent
                                      : palette.line2,
                            },
                            on && { boxShadow: `0 0 0 3px ${palette.wash}` },
                        ]}
                    >
                        {value[i] !== undefined ? (
                            <Text style={[styles.digit, { color: palette.ink }]}>{value[i]}</Text>
                        ) : on && typing && (blink || reduce) ? (
                            <View style={[styles.caret, { backgroundColor: palette.accent }]} />
                        ) : null}
                    </View>
                );
            })}
            <TextInput
                autoFocus
                value={value}
                onChangeText={onChange}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={length + 2}
                caretHidden
                selectionColor="transparent"
                accessibilityLabel="Sign-in code"
                accessibilityValue={{ text: value === "" ? "empty" : value.split("").join(" ") }}
                style={styles.input}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: "row", justifyContent: "center", gap: 8 },
    box: {
        flex: 1,
        maxWidth: 48,
        height: 58,
        borderRadius: 4,
        borderWidth: 1.5,
        alignItems: "center",
        justifyContent: "center",
    },
    gap: { marginLeft: 10 },
    digit: { fontFamily: FONT.sansMedium, fontSize: 26, fontVariant: ["tabular-nums"] },
    caret: { width: 2, height: 26 },
    // Over the boxes so a tap focuses it and a long press can paste, with its own text unseen.
    input: { ...StyleSheet.absoluteFill, color: "transparent", fontSize: 1 },
});
