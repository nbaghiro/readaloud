import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton, PlayButton } from "./button.tsx";
import { FONT } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { SectionStrip, type StripCell } from "./section-strip.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * Under the page: a chevron that opens the player, the section strip, then speed, previous
 * sentence, play, next sentence and the time left.
 */
export function ReaderDock({
    cells,
    speed,
    playing,
    remaining,
    onOpenPlayer,
    onSpeed,
    onPrevious,
    onToggle,
    onNext,
}: {
    cells: readonly StripCell[];
    speed: number;
    playing: boolean;
    remaining: string;
    onOpenPlayer: () => void;
    onSpeed: () => void;
    onPrevious: () => void;
    onToggle: () => void;
    onNext: () => void;
}) {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    return (
        <View
            style={[
                styles.dock,
                {
                    backgroundColor: palette.bg,
                    borderTopColor: palette.rule,
                    paddingBottom: Math.max(insets.bottom, 12) + 4,
                },
            ]}
        >
            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open player"
                hitSlop={10}
                onPress={onOpenPlayer}
                style={styles.grab}
            >
                <Icon name="chevU" color={palette.ink3} size={ICON_SIZE.small} />
            </Pressable>
            <SectionStrip cells={cells} playing={playing} />
            <View style={styles.controls}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Speed, ${speed.toFixed(2)} times`}
                    onPress={onSpeed}
                    style={({ pressed }) => [
                        styles.speed,
                        { borderColor: palette.line2, opacity: pressed ? 0.6 : 1 },
                    ]}
                >
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={DOCK_SCALE}
                        style={[styles.speedText, { color: palette.ink }]}
                    >
                        {speed.toFixed(2)}×
                    </Text>
                </Pressable>
                <IconButton icon="prev" label="Previous sentence" onPress={onPrevious} />
                <PlayButton playing={playing} onPress={onToggle} />
                <IconButton icon="next" label="Next sentence" onPress={onNext} />
                <Text
                    accessibilityLabel={`${remaining.replace("−", "")} left`}
                    numberOfLines={1}
                    maxFontSizeMultiplier={DOCK_SCALE}
                    style={[styles.remaining, { color: palette.ink2 }]}
                >
                    {remaining}
                </Text>
            </View>
        </View>
    );
}

/** The dock's numbers stay on one line at every text size. */
const DOCK_SCALE = 1.2;

const styles = StyleSheet.create({
    dock: { borderTopWidth: 1, paddingTop: 8, paddingHorizontal: 18 },
    grab: {
        alignSelf: "center",
        width: 40,
        height: 16,
        alignItems: "center",
        marginTop: -2,
        marginBottom: 4,
    },
    controls: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 10,
    },
    speed: {
        minWidth: 60,
        minHeight: 34,
        borderRadius: 3,
        borderWidth: 1,
        paddingHorizontal: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    speedText: { fontFamily: FONT.sansMedium, fontSize: 13.5, fontVariant: ["tabular-nums"] },
    remaining: {
        minWidth: 60,
        textAlign: "right",
        fontFamily: FONT.sans,
        fontSize: 13,
        fontVariant: ["tabular-nums"],
    },
});
