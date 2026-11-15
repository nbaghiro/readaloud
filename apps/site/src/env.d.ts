interface ImportMetaEnv {
    readonly PUBLIC_SITE_URL?: string;
    readonly PUBLIC_SUPPORT_EMAIL?: string;
    readonly PUBLIC_APP_STORE_URL?: string;
    readonly PUBLIC_PLAY_STORE_URL?: string;
    readonly PUBLIC_WAITLIST_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
