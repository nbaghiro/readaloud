import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/**
 * The design's icon set: a 24 pt grid, 1.7 pt stroke, round caps and joins, in the current colour.
 * Transport glyphs are filled. Sizes follow the design: 22 by default, 18 small, 28 large.
 */

const FILLED = { fill: "currentColor", stroke: "none" } as const;

const GLYPHS = {
    home: () => <Path d="M4 10.5 12 4l8 6.5V19.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />,
    compass: () => (
        <>
            <Circle cx={12} cy={12} r={8.5} />
            <Path d="m15.5 8.5-2 5-5 2 2-5z" />
        </>
    ),
    plus: () => <Path d="M12 5v14M5 12h14" />,
    library: () => <Path d="M5 4.5h3v15H5zM10.5 4.5h3v15h-3zM15.8 5.6l2.8-.8 3.2 14.4-2.8.8z" />,
    sliders: () => (
        <>
            <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <Circle cx={15} cy={7} r={2} />
            <Circle cx={9} cy={17} r={2} />
        </>
    ),
    upload: () => (
        <Path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M5 14.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4.5" />
    ),
    scan: () => (
        <Path d="M4 8.5V5a1 1 0 0 1 1-1h3.5M15.5 4H19a1 1 0 0 1 1 1v3.5M20 15.5V19a1 1 0 0 1-1 1h-3.5M8.5 20H5a1 1 0 0 1-1-1v-3.5M8 9h8M8 12h8M8 15h5" />
    ),
    link: () => (
        <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    ),
    mail: () => (
        <>
            <Rect x={3.5} y={5.5} width={17} height={13} rx={2} />
            <Path d="m4 7.5 8 5.5 8-5.5" />
        </>
    ),
    paste: () => (
        <Path d="M9 3.5h6v3H9zM7.5 5H6a1 1 0 0 0-1 1v13.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-1.5M8.5 11h7M8.5 14.5h7M8.5 18h4" />
    ),
    drive: () => <Path d="M9 4h6l6 10.5-3 5H6l-3-5zM3 14.5h18M9 4l6 10.5M15 4 9 14.5" />,
    box: () => <Path d="m4 7.5 8-4 8 4-8 4zM4 7.5v8.5l8 4.5 8-4.5V7.5M12 11.5v9" />,
    more: () => (
        <>
            <Circle cx={5.5} cy={12} r={1.3} {...FILLED} />
            <Circle cx={12} cy={12} r={1.3} {...FILLED} />
            <Circle cx={18.5} cy={12} r={1.3} {...FILLED} />
        </>
    ),
    dots: () => (
        <>
            <Circle cx={12} cy={5.5} r={1.3} {...FILLED} />
            <Circle cx={12} cy={12} r={1.3} {...FILLED} />
            <Circle cx={12} cy={18.5} r={1.3} {...FILLED} />
        </>
    ),
    play: () => (
        <Path
            d="M8 5.6v12.8a.9.9 0 0 0 1.4.8l10-6.4a.9.9 0 0 0 0-1.6l-10-6.4A.9.9 0 0 0 8 5.6z"
            {...FILLED}
        />
    ),
    pause: () => <Path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.4z" {...FILLED} />,
    prev: () => (
        <>
            <Path d="M6 5.5v13" />
            <Path
                d="M18 6.4v11.2a.6.6 0 0 1-.9.5L9 12.5a.6.6 0 0 1 0-1l8.1-5.6a.6.6 0 0 1 .9.5z"
                {...FILLED}
            />
        </>
    ),
    next: () => (
        <>
            <Path d="M18 5.5v13" />
            <Path
                d="M6 6.4v11.2a.6.6 0 0 0 .9.5l8.1-5.6a.6.6 0 0 0 0-1L6.9 5.9a.6.6 0 0 0-.9.5z"
                {...FILLED}
            />
        </>
    ),
    prevsec: () => <Path d="M11 6.5v11l-7-5.5zM20 6.5v11l-7-5.5z" {...FILLED} />,
    nextsec: () => <Path d="M13 6.5v11l7-5.5zM4 6.5v11l7-5.5z" {...FILLED} />,
    chevL: () => <Path d="m15 5-7 7 7 7" />,
    chevD: () => <Path d="m5 9 7 7 7-7" />,
    chevR: () => <Path d="m9 5 7 7-7 7" />,
    chevU: () => <Path d="m5 15 7-7 7 7" />,
    x: () => <Path d="M6 6l12 12M18 6 6 18" />,
    list: () => <Path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
    type: () => (
        <Path d="M3.5 18 8.5 6l5 12M5.2 14h6.6M15.5 13a2.5 2.5 0 0 1 5 0v5M20.5 15.2c-3.2-.4-5 .4-5 1.6 0 .8.7 1.4 1.8 1.4 1.8 0 3.2-1.2 3.2-3" />
    ),
    voice: () => (
        <>
            <Circle cx={9} cy={8.5} r={3.5} />
            <Path d="M3 20a6 6 0 0 1 12 0M17.5 7a5 5 0 0 1 0 6.5M20 4.5a8.5 8.5 0 0 1 0 11.5" />
        </>
    ),
    moon: () => <Path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" />,
    note: () => <Path d="M7 4h10v16l-5-3.5L7 20z" />,
    search: () => (
        <>
            <Circle cx={11} cy={11} r={6.5} />
            <Path d="m16 16 4 4" />
        </>
    ),
    folder: () => (
        <Path d="M3.5 7a1 1 0 0 1 1-1h4.6l2 2h8.4a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" />
    ),
    check: () => <Path d="m5 12.5 4.5 4.5L19 7.5" />,
    file: () => (
        <Path d="M7 3.5h7l4.5 4.5v12a.5.5 0 0 1-.5.5H7a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5zM14 3.5V8h4.5" />
    ),
    cloud: () => <Path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 11a3.75 3.75 0 0 1-.5 7.5z" />,
    zotero: () => (
        <>
            <Rect x={4} y={4} width={16} height={16} rx={3} />
            <Path d="M8.5 8.5h7l-7 7h7" />
        </>
    ),
    image: () => (
        <>
            <Rect x={3.5} y={5} width={17} height={14} rx={2} />
            <Circle cx={9} cy={10} r={1.6} />
            <Path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4" />
        </>
    ),
    flash: () => <Path d="M13 3 5.5 13H11l-1 8 7.5-10H12z" />,
    user: () => (
        <>
            <Circle cx={12} cy={8} r={4} />
            <Path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
        </>
    ),
    heart: () => (
        <Path d="M12 19.5s-7.5-4.6-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.4-7.5 10-7.5 10z" />
    ),
    skip: () => <Path d="M4 12h9M10 8l4 4-4 4M18 6v12" />,
    sort: () => <Path d="M7 5v14M4 8l3-3 3 3M17 19V5M14 16l3 3 3-3" />,
    flag: () => <Path d="M5 21V4.5M5 5h11l-2 4 2 4H5" />,
    code: () => <Path d="m8 7-5 5 5 5M16 7l5 5-5 5" />,
    sigma: () => <Path d="M17 5H7l6 7-6 7h10" />,
} satisfies Record<string, () => ReactNode>;

export type IconName = keyof typeof GLYPHS;

export const ICON_SIZE = { small: 18, regular: 22, large: 28 } as const;

export function Icon({
    name,
    color,
    size = ICON_SIZE.regular,
    style,
}: {
    name: IconName;
    color: string;
    size?: number;
    style?: StyleProp<ViewStyle>;
}) {
    return (
        <Svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            color={color}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={style}
        >
            {GLYPHS[name]()}
        </Svg>
    );
}
