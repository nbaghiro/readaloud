/**
 * Everything that changes when the app is renamed. "readaloud" is a working name, and so are the
 * bundle id and the email-in domain. `app.config.ts` and the app both read from here.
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
    /** Placeholder. Forwarding addresses are `<local part>@<this domain>`. */
    emailInDomain: "inbox.readaloud.app",
    /** Demo account emails use this domain. Development builds only. */
    demoDomain: "demo.readaloud.app",
    publisher: "GalleoApp, Inc.",
    termsUrl: "https://readaloud.app/terms",
    privacyUrl: "https://readaloud.app/privacy",
} as const;
