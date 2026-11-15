import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Document } from "@readaloud/core/document";
import { forwardingLocalPart } from "@readaloud/core/email-address";
import { itemFor } from "@readaloud/core/library-item";
import type {
    Folder,
    LibraryItem,
    Note,
    Progress,
    ReadingSettings,
    SyncRecord,
} from "@readaloud/core/library-sync";
import { findSentenceId, noteQuote } from "@readaloud/core/note-quote";
import { TRIAL_DAYS } from "@readaloud/core/plan";
import { sentenceAtFraction, timeline } from "@readaloud/core/progress";
import type { Entitlement } from "@readaloud/core/purchases";
import { withDefaults } from "@readaloud/core/reading-settings";
import { selectionWithout } from "@readaloud/core/sections";
import { recordKey } from "@readaloud/core/sync-merge";
import { durationMs } from "@readaloud/core/timing";
import { and, eq, isNull } from "drizzle-orm";
import {
    accounts,
    db,
    documents,
    migrate,
    records,
    sql,
    suggestionSignals,
    type Tx,
} from "./db.ts";
import { storeDocument } from "./documents.ts";
import { writeEntitlement } from "./entitlement.ts";
import { log } from "./http.ts";
import { writeRecord } from "./library.ts";
import { keys, removePrefix } from "./storage.ts";
import { TEST_ACCOUNTS, type TestAccount } from "./test-accounts.ts";

/**
 * `pnpm seed`: creates the test accounts as regular accounts with the papers in `papers/`, their
 * folders, progress, notes, settings and plan. Times are set relative to now, so libraries look
 * recent. Running it again puts each account back as it's defined: what the seed defines is
 * written again, anything else in the account is deleted with a tombstone so a signed-in phone
 * sees it go, suggestion history is cleared, and stored files are uploaded only when they changed.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;
const PAPERS = new URL("../papers/", import.meta.url).pathname;
/** The product the app's purchase stand-in uses for a yearly plan. */
const YEARLY = "app.readaloud.yearly";

type PaperFiles = { doc: Document; files: Map<string, Buffer> };

type Manifest = { papers: { arxivId: string; dir: string }[] };

async function loadPaper(dir: string): Promise<PaperFiles> {
    const folder = join(PAPERS, dir);
    const doc = JSON.parse(await readFile(join(folder, "document.json"), "utf8")) as Document;
    const files = new Map<string, Buffer>();
    for (const name of await readdir(folder)) {
        if (name !== "document.json") files.set(name, await readFile(join(folder, name)));
    }
    return { doc, files };
}

/** A UUID derived from its parts, so the same account, paper or folder keeps its id. */
export function stableId(...parts: string[]): string {
    const hex = createHash("sha256").update(parts.join("\u0000")).digest("hex");
    const variant = ((parseInt(hex[16] ?? "0", 16) & 0x3) | 0x8).toString(16);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** An entitlement in the account's plan: a trial `days` in, active yearly, or expired `days` ago. */
export function entitlementFor(account: TestAccount, now: number): Entitlement {
    const days = account.planDays ?? 0;
    switch (account.plan) {
        case "trial":
            return {
                state: "trial",
                productId: YEARLY,
                trialStartedAt: now - days * DAY,
                expiresAt: now + (TRIAL_DAYS - days) * DAY,
                willRenew: true,
            };
        case "active":
            return {
                state: "active",
                productId: YEARLY,
                trialStartedAt: now - 60 * DAY,
                expiresAt: now + 300 * DAY,
                willRenew: true,
            };
        case "expired":
            return {
                state: "expired",
                productId: YEARLY,
                trialStartedAt: now - (days + TRIAL_DAYS) * DAY,
                expiresAt: now - days * DAY,
                willRenew: false,
            };
        case "free":
            return {
                state: "free",
                productId: null,
                expiresAt: null,
                willRenew: false,
                trialStartedAt: null,
            };
    }
}

function record<K extends SyncRecord["kind"]>(
    kind: K,
    id: string,
    data: Extract<SyncRecord, { kind: K }>["data"],
    updatedAt: number,
): SyncRecord {
    return { kind, id, updatedAt, deletedAt: null, data } as SyncRecord;
}

/** The account's records as the test account defines them, and the papers they need stored. */
export function plannedLibrary(
    account: TestAccount,
    papers: ReadonlyMap<string, PaperFiles>,
    now: number,
): { records: SyncRecord[]; documents: { id: string; arxivId: string }[] } {
    const onboarded = account.onboarded;
    const settings: ReadingSettings = withDefaults({
        voiceId: account.settings.voiceId,
        speed: account.settings.speed,
        theme: account.settings.theme,
        topics: onboarded ? ["papers"] : [],
        onboarded,
    });
    const out: SyncRecord[] = [record("settings", "settings", settings, now)];
    const docs: { id: string; arxivId: string }[] = [];

    const folders = new Map<string, string>();
    for (const [position, name] of account.folders.entries()) {
        const folder: Folder = { id: stableId(account.email, "folder", name), name, position };
        folders.set(name, folder.id);
        out.push(record("folder", folder.id, folder, now));
    }

    for (const paper of account.papers) {
        const files = papers.get(paper.arxivId);
        if (files === undefined) throw new Error(`${paper.arxivId} isn't in papers/`);
        const id = stableId(account.email, "document", paper.arxivId);
        const doc: Document = { ...files.doc, id };
        docs.push({ id, arxivId: paper.arxivId });
        const addedAt = now - paper.addedDaysAgo * DAY;
        const item: LibraryItem = {
            ...itemFor(doc, id, addedAt),
            folderId: paper.folder === null ? null : (folders.get(paper.folder) ?? null),
            favourite: paper.favourite ?? false,
        };
        out.push(record("item", id, item, addedAt));

        const selection = selectionWithout(doc, paper.sectionsOff ?? []);
        if (paper.progress > 0 || (paper.sectionsOff?.length ?? 0) > 0) {
            const line = timeline(doc, selection, settings.skip);
            const finished = paper.progress >= 1;
            const at = finished
                ? (line.entries.at(-1) ?? null)
                : sentenceAtFraction(line, paper.progress);
            const lastOpenedAt =
                now - Math.min(paper.addedDaysAgo * DAY, (paper.addedDaysAgo + 1) * 5 * HOUR);
            const progress: Progress = {
                id,
                at: at && {
                    sectionId: at.sectionId,
                    blockId: at.blockId,
                    sentenceId: at.sentenceId,
                },
                fraction: Math.min(1, paper.progress),
                listenedMs: Math.round(
                    durationMs(line.totalWords * paper.progress, settings.speed),
                ),
                sections: selection,
                lastOpenedAt,
                finishedAt: finished ? lastOpenedAt : null,
            };
            out.push(record("progress", id, progress, lastOpenedAt));
        }

        for (const wanted of paper.notes ?? []) {
            const sentenceId = findSentenceId(doc, wanted.nearText);
            const quote = sentenceId === null ? null : noteQuote(doc, sentenceId);
            if (quote === null) continue;
            const note: Note = {
                id: stableId(account.email, "note", paper.arxivId, wanted.nearText),
                documentId: id,
                ...quote,
                body: wanted.body,
            };
            out.push(record("note", note.id, note, addedAt + HOUR));
        }
    }
    return { records: out, documents: docs };
}

async function seedAccount(
    account: TestAccount,
    papers: ReadonlyMap<string, PaperFiles>,
    now: number,
): Promise<{ email: string; papers: number; removed: number }> {
    const planned = plannedLibrary(account, papers, now);
    const removedDocuments: string[] = [];
    const removed = await db.transaction(async (tx: Tx) => {
        const id = stableId(account.email, "account");
        const local = forwardingLocalPart(id, account.name);
        await tx
            .insert(accounts)
            .values({ id, email: account.email, name: account.name, emailInLocal: local })
            .onConflictDoUpdate({
                target: accounts.email,
                set: { name: account.name, emailInLocal: local },
            });
        const [row] = await tx
            .select({ id: accounts.id })
            .from(accounts)
            .where(eq(accounts.email, account.email));
        if (!row) throw new Error(`${account.email} wasn't created`);
        const accountId = row.id;

        await writeEntitlement(tx, accountId, entitlementFor(account, now));
        // Suggestions start fresh: nothing shown, dismissed or added yet.
        await tx.delete(suggestionSignals).where(eq(suggestionSignals.accountId, accountId));
        for (const document of planned.documents) {
            const files = papers.get(document.arxivId);
            if (files === undefined) continue;
            await storeDocument(tx, accountId, document.id, files.doc, files.files);
        }
        for (const seeded of planned.records) await writeRecord(tx, accountId, seeded);

        // Anything else the account holds goes, with a tombstone a phone can pull.
        const wanted = new Set(planned.records.map(recordKey));
        const live = await tx
            .select()
            .from(records)
            .where(and(eq(records.accountId, accountId), isNull(records.deletedAt)));
        let count = 0;
        for (const row of live) {
            if (wanted.has(recordKey(row))) continue;
            await writeRecord(tx, accountId, {
                kind: row.kind,
                id: row.id,
                updatedAt: now,
                deletedAt: now,
                data: row.data,
            } as SyncRecord);
            count += 1;
        }
        const keep = new Set(planned.documents.map((d) => d.id));
        const stored = await tx
            .select({ id: documents.id })
            .from(documents)
            .where(eq(documents.accountId, accountId));
        for (const document of stored) {
            if (keep.has(document.id)) continue;
            await tx.delete(documents).where(eq(documents.id, document.id));
            removedDocuments.push(document.id);
        }
        return count;
    });
    for (const id of removedDocuments) await removePrefix(keys.document(id));
    return { email: account.email, papers: planned.documents.length, removed };
}

export async function loadPapers(wanted: readonly TestAccount[]): Promise<Map<string, PaperFiles>> {
    const manifest = JSON.parse(await readFile(join(PAPERS, "manifest.json"), "utf8")) as Manifest;
    const needed = new Set(wanted.flatMap((account) => account.papers.map((p) => p.arxivId)));
    const papers = new Map<string, PaperFiles>();
    for (const paper of manifest.papers) {
        if (needed.has(paper.arxivId)) papers.set(paper.arxivId, await loadPaper(paper.dir));
    }
    return papers;
}

export async function seed(
    wanted: readonly TestAccount[] = TEST_ACCOUNTS,
    now = Date.now(),
): Promise<{ email: string; papers: number; removed: number }[]> {
    const papers = await loadPapers(wanted);
    const done = [];
    for (const account of wanted) done.push(await seedAccount(account, papers, now));
    return done;
}

if (import.meta.main) {
    try {
        await migrate();
        for (const result of await seed()) log("info", "seeded", result);
        await sql.end({ timeout: 5 });
    } catch (error) {
        log("error", "seed failed", { error: String(error) });
        process.exit(1);
    }
}
