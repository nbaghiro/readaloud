import type { RecordKind } from "@readaloud/core/library-sync";
import type { PlanState } from "@readaloud/core/purchases";
import { sql as raw } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate as runMigrations } from "drizzle-orm/postgres-js/migrator";
import {
    bigint,
    boolean,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uuid,
} from "drizzle-orm/pg-core";
import postgres from "postgres";

const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const now = (name: string) => time(name).notNull().defaultNow();
/** Milliseconds since 1970, as the app's contracts count time. */
const ms = (name: string) => bigint(name, { mode: "number" });

export const accounts = pgTable("accounts", {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    name: text("name"),
    /** The forwarding address's local part, made when the account is created. */
    emailInLocal: text("email_in_local").notNull(),
    /** The last record sequence number handed out; each record write takes the next one. */
    seq: bigint("seq", { mode: "number" }).notNull().default(0),
    createdAt: now("created_at"),
});

export const emailCodes = pgTable("email_codes", {
    email: text("email").primaryKey(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    sentAt: now("sent_at"),
    expiresAt: time("expires_at").notNull(),
});

export const sessions = pgTable(
    "sessions",
    {
        tokenHash: text("token_hash").primaryKey(),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: now("created_at"),
        /** Pushed forward each time the session is used; expired sessions are refused. */
        expiresAt: time("expires_at")
            .notNull()
            .default(raw`now() + interval '180 days'`),
    },
    (t) => [index("sessions_account_idx").on(t.accountId)],
);

/**
 * The synced library: one row per record, keyed by account, kind and id. `updatedAt` and
 * `deletedAt` are the phone's clock, as the sync contract says; `seq` orders the changes a pull
 * returns.
 */
export const records = pgTable(
    "records",
    {
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        kind: text("kind").$type<RecordKind>().notNull(),
        id: text("id").notNull(),
        data: jsonb("data").$type<Record<string, unknown>>().notNull(),
        seq: bigint("seq", { mode: "number" }).notNull(),
        updatedAt: ms("updated_at").notNull(),
        deletedAt: ms("deleted_at"),
    },
    (t) => [
        primaryKey({ columns: [t.accountId, t.kind, t.id] }),
        index("records_seq_idx").on(t.accountId, t.seq),
    ],
);

/** A stored document body and its files, in object storage under `documents/<id>/`. */
export const documents = pgTable(
    "documents",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        arxivId: text("arxiv_id"),
        modelVersion: integer("model_version").notNull(),
        /** A hash of the stored body and files, so the seed only uploads what changed. */
        contentHash: text("content_hash").notNull(),
        createdAt: now("created_at"),
    },
    (t) => [index("documents_account_idx").on(t.accountId)],
);

/** The server's mirror of the store's entitlement, one row per account that has one. */
export const entitlements = pgTable("entitlements", {
    accountId: uuid("account_id")
        .primaryKey()
        .references(() => accounts.id, { onDelete: "cascade" }),
    state: text("state").$type<PlanState>().notNull(),
    productId: text("product_id"),
    expiresAt: ms("expires_at"),
    willRenew: boolean("will_renew").notNull().default(false),
    trialStartedAt: ms("trial_started_at"),
    updatedAt: now("updated_at"),
});

/** People waiting for the app, from the site's /get/ page. One row per address. */
export const waitlist = pgTable("waitlist", {
    email: text("email").primaryKey(),
    platform: text("platform").$type<"ios" | "android">(),
    source: text("source").notNull(),
    createdAt: now("created_at"),
});

const schema = { accounts, emailCodes, sessions, records, documents, entitlements, waitlist };

/**
 * Neon's connection strings carry channel_binding=require. postgres.js would send it to the server
 * as a setting, which Postgres refuses, so it's dropped; sslmode=require still keeps TLS on.
 */
export function connectionUrl(url: string): string {
    const parsed = new URL(url);
    if (!parsed.searchParams.has("channel_binding")) return url;
    parsed.searchParams.delete("channel_binding");
    return parsed.toString();
}

export const databaseUrl = connectionUrl(
    process.env.DATABASE_URL ?? "postgres://readaloud:readaloud@localhost:8151/readaloud",
);

// Idle connections close after a minute, so a quiet API lets Neon's compute suspend.
export const sql = postgres(databaseUrl, { max: 10, idle_timeout: 60, onnotice: () => {} });
export const db = drizzle(sql, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function migrate(): Promise<void> {
    await runMigrations(db, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
}

// Not top-level await: drizzle-kit loads this file as CommonJS to read the schema.
if (import.meta.main) {
    migrate()
        .then(() => sql.end())
        .catch((error: unknown) => {
            process.stderr.write(`${String(error)}\n`);
            process.exit(1);
        });
}
