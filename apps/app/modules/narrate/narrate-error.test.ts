/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { narrateErrorCode, narrateErrorMessage } from "./narrate-error.ts";

function nativeError(message: string, code: string): Error {
    return Object.assign(new Error(message), { code });
}

test("reads the module's codes and nothing else", () => {
    assert.equal(narrateErrorCode(nativeError("x", "ERR_NARRATE_VOICE")), "ERR_NARRATE_VOICE");
    assert.equal(narrateErrorCode(nativeError("x", "ERR_FUNCTION_CALL")), null);
    assert.equal(narrateErrorCode({ code: 4 }), null);
    assert.equal(narrateErrorCode(null), null);
    assert.equal(narrateErrorCode("ERR_NARRATE_VOICE"), null);
});

test("drops Expo's wrapper line from the message", () => {
    const error = nativeError(
        "Calling the 'play' function has failed\n→ Caused by: There's nothing ready to play yet.",
        "ERR_NARRATE_EMPTY",
    );
    assert.equal(narrateErrorMessage(error), "There's nothing ready to play yet.");
});

test("keeps a message that has no wrapper", () => {
    const error = nativeError("The voice stopped partway.", "ERR_NARRATE_RENDER");
    assert.equal(narrateErrorMessage(error), "The voice stopped partway.");
});

test("falls back for errors from elsewhere", () => {
    const fallback = "Something went wrong with the narration. Please try again.";
    assert.equal(narrateErrorMessage(new Error("socket hang up")), fallback);
    assert.equal(narrateErrorMessage(undefined), fallback);
});
