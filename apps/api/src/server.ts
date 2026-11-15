import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { accountRoutes } from "./accounts.ts";
import { migrate, sql } from "./db.ts";
import { documentRoutes } from "./documents.ts";
import { emailInRoutes } from "./email-in.ts";
import { entitlementRoutes } from "./entitlement.ts";
import { ApiError, errorDetail, isProduction, log, productionProblems } from "./http.ts";
import { libraryRoutes } from "./library.ts";
import { healthy as storageHealthy } from "./storage.ts";
import { waitlistRoutes } from "./waitlist.ts";

function reachable(): Promise<boolean> {
    return sql`select 1`.then(
        () => true,
        () => false,
    );
}

const SMALL_BODY = 1024 * 1024;

export function createApp(): Hono {
    const app = new Hono();

    app.use("*", async (c, next) => {
        const started = performance.now();
        await next();
        if (c.req.path.startsWith("/health") || c.req.path.startsWith("/v1/files/")) return;
        log("info", "request", {
            method: c.req.method,
            path: c.req.path,
            status: c.res.status,
            ms: Math.round(performance.now() - started),
        });
    });

    // Parsed documents are larger; their route sets its own limit.
    app.use("*", async (c, next) => {
        if (c.req.method === "POST" && c.req.path === "/v1/documents") return next();
        return bodyLimit({
            maxSize: SMALL_BODY,
            onError: (ctx) =>
                ctx.json({ code: "invalid", message: "The request body is too large." }, 413),
        })(c, next);
    });

    // Render checks this one often, so it leaves the database alone and Neon can scale to zero.
    app.get("/health", (c) => c.json({ ok: true }));

    app.get("/health/deep", async (c) => {
        const database = await reachable();
        const storage = await storageHealthy();
        const ok = database && storage;
        return c.json({ ok, database, storage }, ok ? 200 : 503);
    });

    app.route("/", accountRoutes);
    app.route("/", libraryRoutes);
    app.route("/", documentRoutes);
    app.route("/", entitlementRoutes);
    app.route("/", emailInRoutes);
    app.route("/", waitlistRoutes);

    app.notFound((c) => c.json({ code: "not_found", message: "Not found." }, 404));

    app.onError((error, c) => {
        if (error instanceof ApiError) {
            if (error.retryAfter !== null) c.header("retry-after", String(error.retryAfter));
            return c.json(
                { code: error.code, message: error.message, retryAfter: error.retryAfter },
                error.status,
            );
        }
        if (error instanceof HTTPException) {
            return c.json({ code: "unknown", message: error.message }, error.status);
        }
        log("error", "unhandled error", { path: c.req.path, error: errorDetail(error) });
        return c.json({ code: "unknown", message: "Something went wrong. Please try again." }, 500);
    });

    return app;
}

async function main(): Promise<void> {
    const missing = isProduction ? productionProblems() : [];
    if (missing.length > 0) {
        log("error", "refusing to start: production settings are missing or local defaults", {
            missing,
        });
        process.exit(1);
    }
    await migrate();
    const server = serve(
        { fetch: createApp().fetch, port: Number(process.env.PORT ?? 8150) },
        (info) => log("info", "api listening", { port: info.port }),
    );
    const shutdown = (signal: string) => {
        log("info", "shutting down", { signal });
        server.close();
        sql.end({ timeout: 5 }).finally(() => process.exit(0));
    };
    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
}

if (import.meta.main) {
    await main();
}
