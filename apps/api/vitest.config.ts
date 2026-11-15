import { defineConfig } from "vitest/config";

// Integration tests run against the docker compose services, on their own database and bucket.
const env = {
    NODE_ENV: "test",
    DEV_ROUTES: "1",
    LOG_SILENT: "1",
    TRUST_PROXY: "1",
    DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgres://readaloud:readaloud@localhost:8151/readaloud_test",
    S3_BUCKET: process.env.S3_TEST_BUCKET ?? "readaloud-test",
    PUBLIC_API_URL: "http://api.test",
    SMTP_URL: "",
    REVIEW_EMAILS: "",
    REVIEW_CODE: "",
    REVENUECAT_WEBHOOK_AUTH: "test-webhook-auth",
};
Object.assign(process.env, env);

export default defineConfig({
    test: {
        env,
        include: ["src/**/*.test.ts"],
        globalSetup: ["./src/testing.ts"],
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 60_000,
    },
});
