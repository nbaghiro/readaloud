import { useId, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

const FADE = 28;

/**
 * A row too wide for the page that scrolls sideways. The background fades in over whichever edge
 * hides more of it, so it's clear there's more to see. `onWidths` reports the visible width and
 * the content's width.
 */
export function SideScroll({
    background,
    children,
    style,
    contentContainerStyle,
    onWidths,
}: {
    background: string;
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
    onWidths?: (frame: number, content: number) => void;
}) {
    const [frame, setFrame] = useState(0);
    const [content, setContent] = useState(0);
    const [x, setX] = useState(0);
    const before = x > 1;
    const after = frame > 0 && x + frame < content - 1;
    return (
        <View style={[styles.frame, style]}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={32}
                onScroll={(event) => setX(event.nativeEvent.contentOffset.x)}
                onLayout={(event) => {
                    const width = event.nativeEvent.layout.width;
                    setFrame(width);
                    onWidths?.(width, content);
                }}
                onContentSizeChange={(width) => {
                    setContent(width);
                    onWidths?.(frame, width);
                }}
                contentContainerStyle={contentContainerStyle}
            >
                {children}
            </ScrollView>
            {before ? <Fade side="start" color={background} /> : null}
            {after ? <Fade side="end" color={background} /> : null}
        </View>
    );
}

function Fade({ side, color }: { side: "start" | "end"; color: string }) {
    const id = `fade${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
    const start = side === "start";
    return (
        <View pointerEvents="none" style={[styles.fade, start ? styles.start : styles.end]}>
            <Svg width="100%" height="100%">
                <Defs>
                    <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
                        <Stop offset="0" stopColor={color} stopOpacity={start ? 1 : 0} />
                        <Stop offset="1" stopColor={color} stopOpacity={start ? 0 : 1} />
                    </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill={`url(#${id})`} />
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    frame: { position: "relative" },
    fade: { position: "absolute", top: 0, bottom: 0, width: FADE },
    start: { left: 0 },
    end: { right: 0 },
});
