import { Asset } from "expo-asset";
import { File, Paths } from "expo-file-system";
import { demoFixtures } from "./demo-fixtures.ts";
import { plainPath } from "./plain-path.ts";

/** A cover as a local file for the lock screen: bundled, already on the phone, or downloaded. */
export async function artworkFile(uri: string | null): Promise<string | null> {
    if (uri === null) return null;
    try {
        if (uri.startsWith("fixture:")) {
            const module = demoFixtures?.image(uri) ?? null;
            if (module === null) return null;
            const asset = Asset.fromModule(module);
            await asset.downloadAsync();
            return asset.localUri === null ? null : plainPath(asset.localUri);
        }
        if (uri.startsWith("file:")) return plainPath(uri);
        if (/^https?:/.test(uri)) {
            const file = new File(Paths.cache, "artwork", `${hash(uri)}.image`);
            if (!file.exists) {
                file.parentDirectory.create({ intermediates: true, idempotent: true });
                await File.downloadFileAsync(uri, file);
            }
            return plainPath(file.uri);
        }
        return null;
    } catch {
        return null;
    }
}

function hash(text: string): string {
    let value = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        value ^= text.charCodeAt(i);
        value = Math.imul(value, 0x01000193) >>> 0;
    }
    return value.toString(36);
}
