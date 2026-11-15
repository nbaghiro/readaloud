import type { ExpoConfig } from "expo/config";
import { BRAND, SPLASH_SIZE } from "./src/brand.ts";
import { FONT_FILES } from "./src/fonts.ts";
import { DARK, LIGHT } from "./src/theme.ts";

const CAMERA = `${BRAND.name} uses the camera to photograph printed pages so it can read them aloud.`;

const config: ExpoConfig = {
    name: BRAND.name,
    slug: BRAND.slug,
    scheme: BRAND.scheme,
    version: "0.1.0",
    // iPhone only for now. Android comes later behind the same module interfaces.
    platforms: ["ios"],
    orientation: "portrait",
    userInterfaceStyle: "automatic",
    icon: "./assets/icon.png",
    backgroundColor: LIGHT.bg,
    runtimeVersion: { policy: "fingerprint" },
    ios: {
        // Rendered from `brand/` by `brand/render.sh`.
        icon: {
            light: "./assets/icon.png",
            dark: "./assets/icon-dark.png",
            tinted: "./assets/icon-tinted.png",
        },
        bundleIdentifier: BRAND.bundleId,
        ...(process.env.APPLE_TEAM_ID ? { appleTeamId: process.env.APPLE_TEAM_ID } : {}),
        supportsTablet: false,
        config: { usesNonExemptEncryption: false },
        infoPlist: {
            NSCameraUsageDescription: CAMERA,
            // Narration keeps playing with the screen locked.
            UIBackgroundModes: ["audio"],
        },
    },
    android: {
        package: BRAND.bundleId,
        adaptiveIcon: {
            foregroundImage: "./assets/adaptive-foreground.png",
            monochromeImage: "./assets/adaptive-monochrome.png",
            backgroundColor: "#1f3d6b",
        },
    },
    plugins: [
        "expo-router",
        ["expo-build-properties", { ios: { deploymentTarget: "26.0" } }],
        "expo-sqlite",
        ["expo-font", { fonts: FONT_FILES }],
        [
            "expo-splash-screen",
            {
                // The pages that `src/splash.tsx` opens, drawn from `brand/splash-*.svg`.
                image: "./assets/splash.png",
                imageWidth: SPLASH_SIZE,
                backgroundColor: LIGHT.bg,
                dark: { image: "./assets/splash-dark.png", backgroundColor: DARK.bg },
            },
        ],
        ["expo-camera", { cameraPermission: CAMERA, recordAudioAndroid: false }],
        "expo-document-picker",
        // The system photo picker needs no permission; the camera is expo-camera's.
        [
            "expo-image-picker",
            { photosPermission: false, cameraPermission: false, microphonePermission: false },
        ],
        "expo-notifications",
        "expo-web-browser",
        "expo-asset",
        "expo-image",
    ],
    experiments: { typedRoutes: true },
};

export default config;
