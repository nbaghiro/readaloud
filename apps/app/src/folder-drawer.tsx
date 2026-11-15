import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { SERIF_ITALIC } from "./fonts.ts";
import { SmallCaps } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

// The drawing is laid out on a 358 × 290 grid, the width of the Folders tab on a 402-point phone.
const W = 358;
const H = 290;
const SIDE = 22;

const BACK_CARDS = [56, 96, 136].map((y, i) => {
    const tab = [70, 150, 230][i] ?? 0;
    const x = 44 + i * 4;
    return `M${x} 196V${y + 18}h${tab - x}v-12h44v12H${314 - i * 4}V196`;
});
const RULED = [86, 104, 122, 140];

/**
 * An open folder with no papers: a card catalogue drawer drawn in line, with the folder's name on
 * a blank index card, and how papers get into it underneath.
 */
export function FolderDrawer({ name }: { name: string }) {
    const palette = usePalette();
    const { width } = useWindowDimensions();
    const w = Math.min(W, width - SIDE * 2);
    const s = w / W;
    const line = { fill: palette.bg, strokeLinejoin: "round" as const };
    return (
        <View style={styles.wrap}>
            <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={`An empty drawer with ${name} on the card`}
                style={{ width: w, height: H * s }}
            >
                <Svg width={w} height={H * s} viewBox={`0 0 ${W} ${H}`}>
                    <Path
                        d="M30 196 46 150H312L328 196"
                        {...line}
                        stroke={palette.ink}
                        strokeWidth={1.5}
                    />
                    {BACK_CARDS.map((d) => (
                        <Path
                            key={d}
                            d={d}
                            fill={palette.bg}
                            stroke={palette.line2}
                            strokeWidth={1.2}
                        />
                    ))}
                    <Rect
                        x={64}
                        y={20}
                        width={230}
                        height={150}
                        rx={2}
                        fill={palette.bg}
                        stroke={palette.ink}
                        strokeWidth={1.5}
                    />
                    <Path d="M78 64H280" stroke={palette.ink2} strokeWidth={1} />
                    {RULED.map((y) => (
                        <Path key={y} d={`M78 ${y}H280`} stroke={palette.line} strokeWidth={1} />
                    ))}
                    <Circle
                        cx={179}
                        cy={156}
                        r={5}
                        fill={palette.bg}
                        stroke={palette.ink2}
                        strokeWidth={1.2}
                    />
                    <Rect
                        x={22}
                        y={196}
                        width={314}
                        height={84}
                        rx={3}
                        {...line}
                        stroke={palette.ink}
                        strokeWidth={1.5}
                    />
                    <Rect
                        x={144}
                        y={214}
                        width={70}
                        height={26}
                        rx={2}
                        fill={palette.bg}
                        stroke={palette.ink2}
                        strokeWidth={1.2}
                    />
                    <Path
                        d="M157 252c0 10 44 10 44 0"
                        fill="none"
                        stroke={palette.ink}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                    />
                </Svg>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1}
                    style={[
                        styles.cardName,
                        {
                            left: 78 * s,
                            top: 28 * s,
                            width: 202 * s,
                            fontSize: 18 * s,
                            lineHeight: 24 * s,
                            color: palette.ink,
                        },
                    ]}
                >
                    {name}
                </Text>
                <View
                    style={[
                        styles.holder,
                        { left: 144 * s, top: 214 * s, width: 70 * s, height: 26 * s },
                    ]}
                >
                    <SmallCaps
                        size={12 * s}
                        tracking={0.08}
                        color={palette.ink2}
                        maxFontSizeMultiplier={1}
                    >
                        folders
                    </SmallCaps>
                </View>
            </View>
            <Text style={[styles.say, { color: palette.ink2 }]}>
                Long-press a paper on this tab to move it here.
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { alignItems: "center", paddingTop: 16, paddingBottom: 12 },
    cardName: { position: "absolute", ...SERIF_ITALIC },
    holder: { position: "absolute", alignItems: "center", justifyContent: "center" },
    say: {
        ...SERIF_ITALIC,
        fontSize: 16,
        lineHeight: 23,
        textAlign: "center",
        marginTop: 12,
        marginHorizontal: 18,
    },
});
