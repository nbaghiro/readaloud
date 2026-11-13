import { ServiceError } from "@readaloud/core/service-error";

/** Stands in for a service method until its builder writes it. Removed once every fake exists. */
export async function notBuilt(): Promise<never> {
    throw new ServiceError("unknown", "This part of the app isn't built yet.");
}
