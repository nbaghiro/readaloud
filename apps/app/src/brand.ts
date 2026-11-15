/**
 * Everything that changes when the app is renamed. "readaloud" is a working name, and so are the
 * bundle id, the email-in domain and the legal links. `app.config.ts` and the app both read from here.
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
    /**
     * Placeholder on a reserved example domain until the app has its own. Forwarding addresses are
     * `<local part>@<this domain>`.
     */
    emailInDomain: "inbox.example.com",
    /** Demo account emails use this domain. Development builds only. */
    demoDomain: "demo.readaloud.app",
    publisher: "GalleoApp, Inc.",
    /** Placeholder: Apple's standard licence agreement, until the app has its own terms. */
    termsUrl: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
    /** Placeholder: GalleoApp, Inc.'s policy on galleo.app, until the app has its own page. */
    privacyUrl: "https://galleo.app/privacy",
} as const;

/** Points across the splash mark, shared by the native splash and `splash.tsx`. */
export const SPLASH_SIZE = 120;
