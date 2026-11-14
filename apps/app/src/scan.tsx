import { canScan, effectiveState } from "@readaloud/core/plan";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Asset } from "expo-asset";
import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { launchImageLibraryAsync } from "expo-image-picker";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { backend } from "./backend.ts";
import { demoFixtures } from "./demo-fixtures.ts";
import { FONT } from "./fonts.ts";
import { Icon } from "./icons.tsx";
import { newId } from "./ids.ts";
import { useDuration } from "./motion.ts";
import { startIngest } from "./start-ingest.ts";

/** The camera is dark whatever the theme, as in the design. */
const CAM = {
    bg: "#0b0c0d",
    text: "#f1f1f3",
    soft: "#e3e3e6",
    quiet: "#a9a9b2",
    page: "#ecebe6",
    glow: "#3b3c3f",
    deep: "#121315",
};

/** Where the page sits in the frame, from the design's 375 pt phone. */
const PAGE = { width: 252, height: 340, top: 92, tilt: "-3.5deg" };

/**
 * Real page images for a phone without a camera, such as the simulator: page 1 of each demo
 * paper. Development builds only, like the fixtures they come from.
 */
const SAMPLE_PAGES: number[] =
    demoFixtures?.papers
        .map((paper) => demoFixtures?.image(`fixture:${paper.dir}/cover.webp`) ?? null)
        .filter((page) => page !== null) ?? [];

type Mode = "checking" | "camera" | "sample" | "none";

function scansDirectory(): Directory {
    const dir = new Directory(Paths.cache, "scans");
    dir.create({ intermediates: true, idempotent: true });
    return dir;
}

async function keepSample(source: number): Promise<string> {
    const asset = await Asset.fromModule(source).downloadAsync();
    if (asset.localUri === null) throw new Error("The sample page isn't available.");
    const copy = new File(scansDirectory(), `${newId()}.webp`);
    await new File(asset.localUri).copy(copy);
    return copy.uri;
}

/** The simulator has a camera view but no lenses; development builds use sample pages there. */
function checkLenses(view: CameraView | null, setMode: (mode: Mode) => void): void {
    if (view === null) return;
    view.getAvailableLensesAsync().then(
        (lenses) => {
            if (lenses.length > 0) setMode("camera");
            else setMode(__DEV__ && SAMPLE_PAGES.length > 0 ? "sample" : "none");
        },
        () => setMode("camera"),
    );
}

/** Scan pages: the camera with the page outlined, the pages taken so far and the shutter. */
export function Scan() {
    const insets = useSafeAreaInsets();
    const camera = useRef<CameraView>(null);
    const [permission, requestPermission] = useCameraPermissions();
    const [checked, setMode] = useState<Mode>("checking");
    const [pages, setPages] = useState<string[]>([]);
    const [flash, setFlash] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [allowed, setAllowed] = useState(true);
    const denied = permission !== null && !permission.granted && !permission.canAskAgain;
    const mode: Mode = denied ? (__DEV__ && SAMPLE_PAGES.length > 0 ? "sample" : "none") : checked;
    const flashDuration = useDuration(350);
    const [flashOpacity] = useState(() => new Animated.Value(0));

    useEffect(() => {
        backend.purchases.entitlement().then(
            (entitlement) => setAllowed(canScan(effectiveState(entitlement, Date.now()))),
            () => undefined,
        );
    }, []);

    useEffect(() => {
        if (permission !== null && !permission.granted && permission.canAskAgain) {
            requestPermission().catch(() => undefined);
        }
    }, [permission, requestPermission]);

    const onCameraReady = () => checkLenses(camera.current, setMode);
    useEffect(() => {
        if (!permission?.granted || mode !== "checking") return;
        const timer = setTimeout(() => checkLenses(camera.current, setMode), 600);
        return () => clearTimeout(timer);
    }, [permission, mode]);

    // The design's status bar is 44 pt; a taller one moves the page down so the bar stays clear.
    const shift = { marginTop: Math.max(0, insets.top - 44) };
    const sample = SAMPLE_PAGES[pages.length % Math.max(1, SAMPLE_PAGES.length)];

    const showFlash = () => {
        flashOpacity.setValue(1);
        Animated.timing(flashOpacity, {
            toValue: 0,
            duration: flashDuration,
            useNativeDriver: true,
        }).start();
    };

    const shoot = async () => {
        if (!allowed) {
            router.push("/paywall");
            return;
        }
        setMessage(null);
        if (mode === "sample" && sample !== undefined) {
            showFlash();
            const uri = await keepSample(sample);
            setPages((list) => [...list, uri]);
            return;
        }
        if (mode !== "camera" || camera.current === null) return;
        showFlash();
        const photo = await camera.current.takePictureAsync({ quality: 0.8 });
        setPages((list) => [...list, photo.uri]);
    };

    const choose = async () => {
        if (!allowed) {
            router.push("/paywall");
            return;
        }
        const result = await launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsMultipleSelection: true,
            orderedSelection: true,
            quality: 0.8,
        });
        if (result.canceled) return;
        setPages((list) => [...list, ...result.assets.map((asset) => asset.uri)]);
    };

    const done = async () => {
        setBusy(true);
        const error = await startIngest({ kind: "scan", pageUris: pages }, "replace");
        if (error !== null) setMessage(error);
        setBusy(false);
    };

    const failed = () => setMessage("That page couldn't be saved. Please try again.");

    return (
        <View style={styles.screen}>
            <StatusBar style="light" />
            <View style={styles.cam}>
                <Svg style={StyleSheet.absoluteFill}>
                    <Defs>
                        <RadialGradient id="glow" cx="50%" cy="40%" rx="60%" ry="40%">
                            <Stop offset="0" stopColor={CAM.glow} />
                            <Stop offset="1" stopColor={CAM.deep} />
                        </RadialGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#glow)" />
                </Svg>

                {permission?.granted && mode !== "sample" && mode !== "none" ? (
                    <CameraView
                        ref={camera}
                        style={StyleSheet.absoluteFill}
                        facing="back"
                        flash={flash ? "on" : "off"}
                        onCameraReady={onCameraReady}
                    />
                ) : null}

                {mode === "sample" && sample !== undefined ? (
                    <View
                        accessibilityElementsHidden
                        style={[styles.paper, shift, { transform: [{ rotate: PAGE.tilt }] }]}
                    >
                        <Image source={sample} style={styles.paperImage} contentFit="cover" />
                    </View>
                ) : null}
                {mode === "sample" || mode === "camera" ? (
                    <View
                        pointerEvents="none"
                        style={[
                            styles.edge,
                            shift,
                            mode === "sample" ? { transform: [{ rotate: PAGE.tilt }] } : null,
                        ]}
                    />
                ) : null}

                <View style={[styles.top, { top: insets.top + 4 }]}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                        onPress={() => router.back()}
                        style={styles.round}
                    >
                        <Icon name="x" color={CAM.text} />
                    </Pressable>
                    <Text style={styles.title}>Scan pages</Text>
                    <Pressable
                        accessibilityRole="switch"
                        accessibilityLabel="Flash"
                        accessibilityState={{ checked: flash }}
                        onPress={() => setFlash((on) => !on)}
                        style={[styles.round, flash && styles.roundOn]}
                    >
                        <Icon name="flash" color={CAM.text} />
                    </Pressable>
                </View>

                <View style={[styles.hint, shift]} pointerEvents="none">
                    {mode === "none" ||
                    (permission !== null && !permission.granted && mode !== "sample") ? (
                        <Text style={styles.hintText}>
                            {permission !== null && !permission.granted
                                ? "Camera access is off. You can turn it on in Settings."
                                : "There's no camera available on this iPhone."}
                        </Text>
                    ) : mode === "sample" ? (
                        <Text style={styles.hintText}>
                            Page found. Hold still or tap the shutter.
                        </Text>
                    ) : mode === "camera" ? (
                        <Text style={styles.hintText}>
                            Fit the page inside the frame, then tap the shutter.
                        </Text>
                    ) : null}
                </View>
                {permission !== null && !permission.granted && !permission.canAskAgain ? (
                    <Pressable
                        accessibilityRole="link"
                        onPress={() => {
                            Linking.openSettings().catch(() => undefined);
                        }}
                        style={[styles.settings, shift]}
                    >
                        <Text style={styles.settingsText}>Open Settings</Text>
                    </Pressable>
                ) : null}

                <Animated.View
                    pointerEvents="none"
                    style={[StyleSheet.absoluteFill, styles.flash, { opacity: flashOpacity }]}
                />
            </View>

            <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
                <View style={styles.thumbs}>
                    {pages.length === 0 ? (
                        <Text style={styles.empty}>{message ?? "Pages you take appear here."}</Text>
                    ) : (
                        pages.slice(-6).map((uri, i, shown) => (
                            <View key={uri} style={styles.thumb}>
                                <Image
                                    source={{ uri }}
                                    style={styles.thumbImage}
                                    contentFit="cover"
                                />
                                {i === shown.length - 1 ? (
                                    <Text style={styles.count}>{pages.length}</Text>
                                ) : null}
                            </View>
                        ))
                    )}
                </View>
                {message !== null && pages.length > 0 ? (
                    <Text style={styles.message}>{message}</Text>
                ) : null}
                <View style={styles.shutterRow}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Choose page photos"
                        hitSlop={6}
                        onPress={() => {
                            choose().catch(failed);
                        }}
                        style={styles.side}
                    >
                        <Icon name="image" color="#ffffff" />
                    </Pressable>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Take photo"
                        disabled={mode === "checking" || mode === "none"}
                        onPress={() => {
                            shoot().catch(failed);
                        }}
                        style={styles.shutter}
                    >
                        {({ pressed }) => (
                            <View
                                style={[
                                    styles.shutterInner,
                                    pressed && { transform: [{ scale: 0.9 }] },
                                ]}
                            />
                        )}
                    </Pressable>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ disabled: pages.length === 0 || busy, busy }}
                        disabled={pages.length === 0 || busy}
                        onPress={() => {
                            done().catch(() => setBusy(false));
                        }}
                        style={[styles.done, { opacity: pages.length === 0 ? 0.45 : 1 }]}
                    >
                        <Text style={styles.doneText}>{`Done · ${pages.length}`}</Text>
                    </Pressable>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: CAM.bg },
    cam: { flex: 1, overflow: "hidden" },
    paper: {
        position: "absolute",
        alignSelf: "center",
        top: PAGE.top,
        width: PAGE.width,
        height: PAGE.height,
        borderRadius: 3,
        backgroundColor: "#f2f1ec",
        shadowColor: "#000000",
        shadowOpacity: 0.5,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 20 },
    },
    paperImage: { flex: 1, borderRadius: 3 },
    edge: {
        position: "absolute",
        alignSelf: "center",
        top: PAGE.top - 10,
        width: PAGE.width + 16,
        height: PAGE.height + 20,
        borderWidth: 2,
        borderColor: "#ffffff",
        borderRadius: 4,
    },
    top: {
        position: "absolute",
        left: 0,
        right: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 12,
        paddingVertical: 4,
    },
    round: {
        width: 40,
        height: 40,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.35)",
    },
    roundOn: { backgroundColor: "rgba(255, 255, 255, 0.28)" },
    title: { fontFamily: FONT.sansSemiBold, fontSize: 15, color: CAM.text },
    hint: {
        position: "absolute",
        top: PAGE.top + PAGE.height + 38,
        left: 22,
        right: 22,
        alignItems: "center",
    },
    hintText: {
        fontFamily: FONT.sansMedium,
        fontSize: 13.5,
        color: CAM.soft,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 7,
        overflow: "hidden",
        textAlign: "center",
    },
    settings: {
        position: "absolute",
        top: PAGE.top + PAGE.height + 84,
        alignSelf: "center",
        padding: 8,
    },
    settingsText: { fontFamily: FONT.sansSemiBold, fontSize: 14, color: "#ffffff" },
    flash: { backgroundColor: "#ffffff" },
    bottom: { backgroundColor: CAM.bg, paddingTop: 14, paddingHorizontal: 22 },
    thumbs: { flexDirection: "row", gap: 8, marginBottom: 16, minHeight: 52 },
    empty: { alignSelf: "center", fontFamily: FONT.sans, fontSize: 13, color: CAM.quiet },
    thumb: {
        width: 38,
        height: 52,
        borderRadius: 3,
        borderWidth: 2,
        borderColor: "#ffffff",
        backgroundColor: CAM.page,
    },
    thumbImage: { flex: 1, borderRadius: 1 },
    count: {
        position: "absolute",
        bottom: -2,
        right: -6,
        width: 16,
        lineHeight: 16,
        borderRadius: 4,
        overflow: "hidden",
        backgroundColor: "#ffffff",
        color: "#111111",
        fontFamily: FONT.sansSemiBold,
        fontSize: 10,
        textAlign: "center",
    },
    message: {
        fontFamily: FONT.sans,
        fontSize: 13,
        color: CAM.quiet,
        marginTop: -6,
        marginBottom: 12,
    },
    shutterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    side: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
    shutter: {
        width: 74,
        height: 74,
        borderRadius: 999,
        borderWidth: 4,
        borderColor: "#ffffff",
        alignItems: "center",
        justifyContent: "center",
    },
    shutterInner: { width: 58, height: 58, borderRadius: 999, backgroundColor: "#ffffff" },
    done: {
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: "#ffffff",
        justifyContent: "center",
    },
    doneText: { fontFamily: FONT.sansSemiBold, fontSize: 14, color: "#111111" },
});
