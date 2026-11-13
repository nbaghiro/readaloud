/**
 * Sign-in with an email and a six digit code, and the account behind it. Errors are
 * `ServiceError`s: `invalid` for a malformed email or a wrong code, `expired` for an old code,
 * `rate_limited` when codes are asked for too often, `unauthorized` once a session has ended.
 */

export type Account = {
    id: string;
    email: string;
    name: string | null;
    createdAt: number;
};

export type Session = {
    accountId: string;
    email: string;
    /** Opaque to the app. The HTTP implementation sends it as a bearer token. */
    token: string;
    createdAt: number;
};

export type CodeRequest = {
    email: string;
    /** When the code stops working, in milliseconds since 1970. */
    expiresAt: number;
    /** The earliest time another code can be asked for. */
    resendAt: number;
};

export interface AccountService {
    /** Sends a six digit code to `email`, creating the account on first use. */
    requestCode(email: string): Promise<CodeRequest>;
    /** Exchanges the code for a session, which the implementation keeps on the phone. */
    verifyCode(email: string, code: string): Promise<Session>;
    /** The session kept on the phone, or null when signed out. Never touches the network. */
    currentSession(): Promise<Session | null>;
    getAccount(): Promise<Account>;
    updateAccount(patch: { name?: string | null }): Promise<Account>;
    /** Ends the session here. Local data is cleared by the caller. */
    signOut(): Promise<void>;
    /** Deletes the account and everything stored for it (App Store guideline 5.1.1(v)). */
    deleteAccount(): Promise<void>;
}
