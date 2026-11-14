/** An absolute path from a file system URI. */
export function plainPath(uri: string): string {
    return decodeURIComponent(uri.replace(/^file:\/\//, "")).replace(/\/$/, "");
}
