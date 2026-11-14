import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { demoFixtures } from "./demo-fixtures.ts";
import { PageThumbnail } from "./page-thumbnail.tsx";
import { usePalette } from "./use-palette.ts";

/** Page 1 of the original: a fixture or saved image when there is one, a drawn page otherwise. */
export function Cover({
    uri,
    width,
    height,
}: {
    uri: string | null;
    width: number;
    height: number;
}) {
    const palette = usePalette();
    const source = coverSource(uri);
    if (source === null) return <PageThumbnail width={width} height={height} />;
    return (
        <View
            style={[
                styles.frame,
                { width, height, borderColor: palette.line2, backgroundColor: "#ffffff" },
            ]}
        >
            <Image
                source={source}
                style={styles.image}
                contentFit="cover"
                contentPosition="top"
                accessibilityIgnoresInvertColors
            />
        </View>
    );
}

function coverSource(uri: string | null): number | { uri: string } | null {
    if (uri === null) return null;
    if (uri.startsWith("fixture:")) return demoFixtures?.image(uri) ?? null;
    return { uri };
}

const styles = StyleSheet.create({
    frame: { borderRadius: 2, borderWidth: 1, overflow: "hidden" },
    image: { width: "100%", height: "100%" },
});
