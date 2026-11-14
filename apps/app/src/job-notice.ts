import type { IngestJob } from "@readaloud/core/ingest";
import {
    getPermissionsAsync,
    requestPermissionsAsync,
    scheduleNotificationAsync,
    setNotificationHandler,
} from "expo-notifications";
import { backend } from "./backend.ts";
import { libraryItems } from "./library.ts";

/**
 * "You'll get a notification when it's ready": when the person leaves the Processing screen while
 * a job is still running, permission is asked for then, and a notification is posted when the
 * paper is in the library.
 */

const noticed = new Set<string>();

async function allowed(): Promise<boolean> {
    const current = await getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await requestPermissionsAsync()).granted;
}

async function post(job: IngestJob): Promise<void> {
    const title = libraryItems().find((item) => item.id === job.documentId)?.title;
    setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
        }),
    });
    await scheduleNotificationAsync({
        content: {
            title: "Ready to listen",
            body:
                title === undefined
                    ? "Your paper is in your library."
                    : `${title} is in your library.`,
            data: { jobId: job.id, documentId: job.documentId },
        },
        trigger: null,
    });
}

/** Posts a notification once the job is done. Does nothing if notifications aren't allowed. */
export function noticeWhenDone(jobId: string): void {
    if (noticed.has(jobId)) return;
    noticed.add(jobId);
    allowed().then(
        (ok) => {
            if (!ok) return;
            const stop = backend.ingest.watch(jobId, (job) => {
                if (job.state === "queued" || job.state === "running") return;
                stop();
                // The library pull that follows a finished job runs first, so the title is known.
                if (job.state === "done") setTimeout(() => post(job).catch(() => undefined), 1500);
            });
        },
        () => undefined,
    );
}
