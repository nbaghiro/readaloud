/**
 * Everything that changes when the app is renamed. The bundle id is still a placeholder. The
 * email-in domain is the API's EMAIL_IN_DOMAIN. `app.config.ts` and the app both read from here.
 */
export const BRAND = {
    /** Under the icon and in the store. */
    name: "Readaloud",
    /** The masthead on Home, set lower case in EB Garamond. */
    wordmark: "readaloud",
    slug: "readaloud",
    scheme: "readaloud",
    /** Placeholder until the name is decided. */
    bundleId: "app.readaloud",
    publisher: "GalleoApp, Inc.",
    /** The site's legal pages, written for this app. */
    termsUrl: "https://readaloud.live/terms/",
    privacyUrl: "https://readaloud.live/privacy/",
} as const;

/** Points across the splash mark, shared by the native splash and `splash.tsx`. */
export const SPLASH_SIZE = 120;
