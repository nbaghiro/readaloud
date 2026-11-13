// A hand-made stand-in until `pnpm demo:build` generates this file and the real fixtures.

export const MANIFEST: unknown = require("./manifest.json");

export const DOCUMENTS: Record<string, () => unknown> = {
    "1706.03762": () => require("./papers/1706.03762/document.json"),
};

/** `fixture:<dir>/<file>` image refs to bundled assets. */
export const IMAGES: Record<string, number> = {};
