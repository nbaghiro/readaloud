import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ONBOARDING_SAMPLE } from "./onboarding-sample.ts";

test("the onboarding sample is the paper's introduction as the parser reads it", () => {
    const paper = JSON.parse(
        readFileSync(new URL("../../api/papers/1706.03762/document.json", import.meta.url), "utf8"),
    );
    assert.equal(ONBOARDING_SAMPLE.title, paper.title);
    assert.equal(ONBOARDING_SAMPLE.modelVersion, paper.modelVersion);
    assert.deepEqual(ONBOARDING_SAMPLE.authors, paper.authors);
    assert.deepEqual(ONBOARDING_SAMPLE.source, paper.source);
    assert.deepEqual(ONBOARDING_SAMPLE.sections, [
        paper.sections.find((section: { title: string }) => section.title === "Introduction"),
    ]);
});
