import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet } from "react-native";
import { DURATION, EASE, useDuration } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

/**
 * 44 by 26, ink blue when on. With `onChange` left out it's drawn only, for rows whose whole
 * surface is the control.
 */
export function Toggle({
    on,
    onChange,
    label,
}: {
    on: boolean;
    onChange?: (on: boolean) => void;
    label?: string;
}) {
    const palette = usePalette();
    const duration = useDuration(DURATION.toggle);
    const [position] = useState(() => new Animated.Value(on ? 1 : 0));
    useEffect(() => {
        Animated.timing(position, {
            toValue: on ? 1 : 0,
            duration,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [on, duration, position]);
    const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [0, 18] });
    return (
        <Pressable
            accessibilityRole="switch"
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            disabled={onChange === undefined}
            onPress={() => onChange?.(!on)}
            style={[styles.track, { backgroundColor: on ? palette.fill : palette.line2 }]}
        >
            <Animated.View
                style={[
                    styles.knob,
                    { backgroundColor: on ? palette.onAccent : "#ffffff" },
                    { transform: [{ translateX }] },
                ]}
            />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    track: { width: 44, height: 26, borderRadius: 999 },
    knob: {
        position: "absolute",
        top: 3,
        left: 3,
        width: 20,
        height: 20,
        borderRadius: 999,
        shadowColor: "#000000",
        shadowOpacity: 0.2,
        shadowRadius: 1.5,
        shadowOffset: { width: 0, height: 1 },
    },
});
