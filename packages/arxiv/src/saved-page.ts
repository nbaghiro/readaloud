/// <reference types="node" />
import { readFileSync } from "node:fs";

/** A page saved in `fixtures/` for the tests. Test-only: nothing imports this outside tests. */
export function savedPage(path: string): string {
    return readFileSync(new URL(`../fixtures/${path}`, import.meta.url), "utf8");
}
