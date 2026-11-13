/** What the app needs before its first screen: the database open and the session known. */
export type Startup = {
    ready: boolean;
    signedIn: boolean;
    onboarded: boolean;
};

export function useStartup(): Startup {
    return { ready: true, signedIn: true, onboarded: true };
}
