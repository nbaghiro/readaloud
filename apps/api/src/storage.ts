import {
    DeleteObjectsCommand,
    GetObjectCommand,
    HeadBucketCommand,
    ListObjectsV2Command,
    NoSuchKey,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";

/**
 * Object storage: each document's body and files under `documents/<id>/`. RustFS locally (docker
 * compose), any S3-compatible service in production.
 */

export const bucket = process.env.S3_BUCKET ?? "readaloud";

export const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT ?? "http://localhost:8152",
    region: process.env.S3_REGION ?? "auto",
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? "true") === "true",
    credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "readaloud",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "readaloud-local",
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
});

export const keys = {
    document: (documentId: string) => `documents/${documentId}/`,
    body: (documentId: string) => `documents/${documentId}/document.json`,
    file: (documentId: string, name: string) => `documents/${documentId}/files/${name}`,
};

export async function put(key: string, data: Buffer | string, contentType: string): Promise<void> {
    await s3.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ContentType: contentType }),
    );
}

/** The object and its type, or null when there's no such object. */
export async function get(key: string): Promise<{ data: Buffer; contentType: string } | null> {
    try {
        const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!res.Body) return null;
        return {
            data: Buffer.from(await res.Body.transformToByteArray()),
            contentType: res.ContentType ?? "application/octet-stream",
        };
    } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw error;
    }
}

export async function list(prefix: string): Promise<string[]> {
    const found: string[] = [];
    let token: string | undefined;
    do {
        const res = await s3.send(
            new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
        );
        for (const item of res.Contents ?? []) if (item.Key) found.push(item.Key);
        token = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token);
    return found;
}

/** Deletes every object under a prefix. */
export async function removePrefix(prefix: string): Promise<number> {
    const found = await list(prefix);
    for (let i = 0; i < found.length; i += 1000) {
        const batch = found.slice(i, i + 1000);
        await s3.send(
            new DeleteObjectsCommand({
                Bucket: bucket,
                Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
            }),
        );
    }
    return found.length;
}

export async function healthy(): Promise<boolean> {
    try {
        await s3.send(new HeadBucketCommand({ Bucket: bucket }));
        return true;
    } catch {
        return false;
    }
}
