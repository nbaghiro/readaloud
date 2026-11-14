import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text } from "react-native";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE, type IconName } from "./icons.tsx";
import { DURATION, EASE, useDuration } from "./motion.ts";
import { usePalette } from "./use-palette.ts";

type ToastMessage = { id: number; text: string; icon?: IconName };

export type ToastState = {
    message: ToastMessage | null;
    show: (text: string, icon?: IconName) => void;
};

const SHOWN_MS = 2600;

/**
 * A screen's toast: `show("Saved sentence 9 to notes")`, then render `<Toast state={...} />`
 * last inside the screen so it sits above the page.
 */
export function useToast(): ToastState {
    const [message, setMessage] = useState<ToastMessage | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
        () => () => {
            if (timer.current !== null) clearTimeout(timer.current);
        },
        [],
    );
    const show = useCallback((text: string, icon?: IconName) => {
        if (timer.current !== null) clearTimeout(timer.current);
        setMessage(icon === undefined ? { id: Date.now(), text } : { id: Date.now(), text, icon });
        timer.current = setTimeout(() => setMessage(null), SHOWN_MS);
    }, []);
    return { message, show };
}

export function Toast({ state, bottom = 170 }: { state: ToastState; bottom?: number }) {
    const message = state.message;
    if (message === null) return null;
    return <ToastView key={message.id} message={message} bottom={bottom} />;
}

function ToastView({ message, bottom }: { message: ToastMessage; bottom: number }) {
    const palette = usePalette();
    const duration = useDuration(DURATION.toast);
    const [rise] = useState(() => new Animated.Value(0));
    useEffect(() => {
        Animated.timing(rise, {
            toValue: 1,
            duration,
            easing: EASE,
            useNativeDriver: true,
        }).start();
    }, [rise, duration]);
    const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });
    return (
        <Animated.View
            accessibilityLiveRegion="polite"
            pointerEvents="none"
            style={[
                styles.toast,
                {
                    bottom,
                    backgroundColor: palette.ink,
                    opacity: rise,
                    transform: [{ translateY }],
                },
            ]}
        >
            {message.icon !== undefined ? (
                <Icon name={message.icon} color={palette.bg} size={ICON_SIZE.small} />
            ) : null}
            <Text style={[styles.text, { color: palette.bg }]}>{message.text}</Text>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    toast: {
        position: "absolute",
        left: 16,
        right: 16,
        zIndex: 90,
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    text: { flex: 1, fontFamily: FONT.sans, fontSize: 13.5 },
});
