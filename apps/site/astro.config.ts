import { defineConfig } from "astro/config";

// The site's origin lives here only. Set PUBLIC_SITE_URL in the build environment when the domain
// is decided.
const site = process.env.PUBLIC_SITE_URL ?? "https://readaloud.app";

export default defineConfig({
    site,
    output: "static",
    trailingSlash: "always",
    server: { host: "127.0.0.1", port: 8159 },
    devToolbar: { enabled: false },
});
