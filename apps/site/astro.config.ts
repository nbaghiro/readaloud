import { defineConfig } from "astro/config";

// The site's origin lives here only. PUBLIC_SITE_URL overrides it, for example for a preview.
const site = process.env.PUBLIC_SITE_URL ?? "https://readaloud.live";

export default defineConfig({
    site,
    output: "static",
    trailingSlash: "always",
    server: { host: "127.0.0.1", port: 8159 },
    devToolbar: { enabled: false },
});
