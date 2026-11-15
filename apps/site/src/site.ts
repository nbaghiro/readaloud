/**
 * Everything on the site that changes with the name, the domain and the store listings. The
 * origin itself is `site` in `astro.config.ts` (PUBLIC_SITE_URL); pages read it as `Astro.site`.
 */
export const NAME = "Readaloud";
/** The wordmark, set lower case in EB Garamond as on the app's Home. */
export const WORDMARK = "readaloud";
export const PUBLISHER = "GalleoApp, Inc.";
export const SUPPORT_EMAIL: string =
    import.meta.env.PUBLIC_SUPPORT_EMAIL ?? "support@readaloud.live";
/** Store links. Until a listing is live, its buttons open our own page, `/get/`. */
export const APP_STORE_URL: string | undefined = import.meta.env.PUBLIC_APP_STORE_URL || undefined;
export const PLAY_STORE_URL: string | undefined =
    import.meta.env.PUBLIC_PLAY_STORE_URL || undefined;
export const APP_STORE_HREF = APP_STORE_URL ?? "/get/";
export const PLAY_STORE_HREF = PLAY_STORE_URL ?? "/get/";
/** Where `/get/` posts the waitlist form. Unset means the form shows its error state. */
export const WAITLIST_URL: string | undefined = import.meta.env.PUBLIC_WAITLIST_URL || undefined;
/**
 * The page background: "margin-notes" writes equation fragments up the page edges, "figures"
 * draws small paper figures in the margins and "mixed" swaps a few notes for figures.
 */
export const ART: "margin-notes" | "figures" | "mixed" = "mixed";
