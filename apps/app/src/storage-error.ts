import { ServiceError, toServiceError } from "@readaloud/core/service-error";

export const DISK_FULL_MESSAGE = "Your iPhone is out of storage. Free up some space and try again.";

/** Maps a failed write on this phone to a message the person can act on. */
export function toStorageError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error;
    const message = error instanceof Error ? error.message : String(error);
    if (/disk is full|SQLITE_FULL|no space|ENOSPC|out of space/i.test(message)) {
        return new ServiceError("unknown", DISK_FULL_MESSAGE);
    }
    return toServiceError(error);
}
