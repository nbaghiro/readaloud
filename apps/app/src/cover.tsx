import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { PageThumbnail } from "./page-thumbnail.tsx";
import { usePalette } from "./use-palette.ts";

/** Page 1 of the original: its image when there is one, a drawn page otherwise. */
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
    if (uri === null) return <PageThumbnail width={width} height={height} />;
    return (
        <View
            style={[
                styles.frame,
                { width, height, borderColor: palette.line2, backgroundColor: "#ffffff" },
            ]}
        >
            <Image
                source={{ uri }}
                style={styles.image}
                contentFit="cover"
                contentPosition="top"
                accessibilityIgnoresInvertColors
            />
        </View>
    );
}

const styles = StyleSheet.create({
    frame: { borderRadius: 2, borderWidth: 1, overflow: "hidden" },
    image: { width: "100%", height: "100%" },
});
