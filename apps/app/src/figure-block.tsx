import type { ImageRef } from "@readaloud/core/document";
import { Image } from "expo-image";
import { Paths } from "expo-file-system";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { demoFixtures } from "./demo-fixtures.ts";
import { usePalette } from "./use-palette.ts";

/** A figure's image at the width of the page, kept to its proportions and at most 420 pt tall. */
export function FigureImage({ image, label }: { image: ImageRef; label: string }) {
    const palette = usePalette();
    const [width, setWidth] = useState(0);
    const source = imageSource(image.uri);
    if (source === null) return null;
    const ratio = image.width > 0 ? image.height / image.width : 0.6;
    const height = Math.min(420, Math.max(60, width * ratio));
    return (
        <View
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            style={[styles.frame, { height: width === 0 ? 0 : height }]}
        >
            {width > 0 ? (
                <Image
                    source={source}
                    accessibilityLabel={label}
                    contentFit="contain"
                    transition={0}
                    style={[styles.image, { backgroundColor: palette.bg }]}
                    accessibilityIgnoresInvertColors
                />
            ) : null}
        </View>
    );
}

function imageSource(uri: string): number | { uri: string } | null {
    if (uri.startsWith("fixture:")) return demoFixtures?.image(uri) ?? null;
    if (uri.startsWith("file:") && !uri.startsWith("file://")) {
        return { uri: `${Paths.document.uri.replace(/\/$/, "")}/${uri.slice(5)}` };
    }
    return { uri };
}

const styles = StyleSheet.create({
    frame: { marginTop: 6, marginBottom: 4 },
    image: { width: "100%", height: "100%" },
});
