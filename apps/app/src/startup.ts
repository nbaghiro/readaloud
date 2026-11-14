import { useEffect } from "react";
import { restoreSession, useSession } from "./session.ts";
import { useAppliedTheme, useSettings } from "./settings.ts";

/** What the app needs before its first screen: the database open and the session known. */
export type Startup = {
    ready: boolean;
    signedIn: boolean;
    onboarded: boolean;
};

export function useStartup(): Startup {
    const session = useSession();
    const settings = useSettings();
    const signedIn = session.status === "signedIn";
    useEffect(() => {
        restoreSession().catch(() => undefined);
    }, []);
    useAppliedTheme(signedIn);
    return {
        ready: session.status !== "loading",
        signedIn,
        onboarded: signedIn && settings.onboarded,
    };
}
