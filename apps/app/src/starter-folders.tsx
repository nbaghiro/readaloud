import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

function pickLabel(name: string): string {
    return `Make a folder named ${name}`;
}

/** A dotted leader, as in a folder row. */
function Leader({ color, opacity }: { color: string; opacity: number }) {
    return (
        <View style={[styles.leader, { opacity }]}>
            <Svg width="100%" height={3}>
                <Line
                    x1={1}
                    y1={1.5}
                    x2="100%"
                    y2={1.5}
                    stroke={color}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeDasharray="0.01 3.5"
                />
            </Svg>
        </View>
    );
}

function StarterRow({
    name,
    own = false,
    onPress,
}: {
    name: string;
    own?: boolean;
    onPress: () => void;
}) {
    const palette = usePalette();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={own ? "Name your own folder" : pickLabel(name)}
            onPress={onPress}
            style={({ pressed }) => [
                styles.row,
                { borderBottomColor: palette.line, opacity: pressed ? 0.6 : 1 },
            ]}
        >
            <View style={styles.plus}>
                <Icon name="plus" color={palette.accent} size={ICON_SIZE.small} />
            </View>
            <Text
                numberOfLines={1}
                style={[
                    styles.name,
                    own ? { ...SERIF_ITALIC, color: palette.ink2 } : { color: palette.ink },
                ]}
            >
                {name}
            </Text>
            <Leader color={palette.ink3} opacity={0.45} />
            <Text style={[styles.add, { color: palette.ink3 }]}>{own ? "" : "Add"}</Text>
        </Pressable>
    );
}

/**
 * The Folders tab with no folders: one sentence, then ready names set like folder rows. A tap
 * makes that folder; "Name your own…" asks for a name.
 */
export function StarterRows({
    names,
    onPick,
    onOwn,
}: {
    names: readonly string[];
    onPick: (name: string) => void;
    onOwn: () => void;
}) {
    const palette = usePalette();
    return (
        <View>
            <Text style={[styles.note, { color: palette.ink2 }]}>
                Folders keep related papers together. Tap one to make it now; you can rename it
                whenever you like.
            </Text>
            <View style={styles.rows}>
                {names.map((name) => (
                    <StarterRow key={name} name={name} onPress={() => onPick(name)} />
                ))}
                <StarterRow name="Name your own…" own onPress={onOwn} />
            </View>
        </View>
    );
}

/** The starters left after the first folder, as one line of links. */
export function StarterAlso({
    names,
    onPick,
}: {
    names: readonly string[];
    onPick: (name: string) => void;
}) {
    const palette = usePalette();
    return (
        <View style={styles.also}>
            <SmallCaps size={13.5} weight="regular" color={palette.ink3} style={styles.alsoLabel}>
                also
            </SmallCaps>
            {names.map((name, i) => (
                <Fragment key={name}>
                    {i > 0 ? (
                        <Text style={[styles.alsoText, { color: palette.ink3 }]}> · </Text>
                    ) : null}
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={pickLabel(name)}
                        hitSlop={{ top: 8, bottom: 8 }}
                        onPress={() => onPick(name)}
                    >
                        {({ pressed }) => (
                            <Text
                                style={[
                                    styles.alsoText,
                                    { color: palette.accent, opacity: pressed ? 0.6 : 1 },
                                ]}
                            >
                                {name}
                            </Text>
                        )}
                    </Pressable>
                </Fragment>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    note: { ...SERIF_ITALIC, fontSize: 15.5, lineHeight: 22.5, marginTop: 4 },
    rows: { marginTop: 6 },
    row: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 6,
        paddingVertical: 11,
        borderBottomWidth: 1,
    },
    plus: { width: 22, alignSelf: "center" },
    name: { flexShrink: 1, fontFamily: FONT.serifMedium, fontSize: 17 },
    leader: { flex: 1, minWidth: 12, alignSelf: "flex-end", marginBottom: 5 },
    add: { fontFamily: FONT.sansMedium, fontSize: 12.5 },
    also: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "baseline",
        marginBottom: 4,
    },
    alsoLabel: { marginRight: 4 },
    alsoText: { fontFamily: FONT.serif, fontSize: 13.5, lineHeight: 21.5 },
});
