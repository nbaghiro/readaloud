import type { Span } from "@readaloud/core/document";
import { describe, expect, it } from "vitest";
import { algorithmLayout } from "./algorithm-layout.ts";

const bold = (text: string): Span => ({ kind: "emphasis", text, style: "bold" });
const text = (value: string): Span => ({ kind: "text", text: value });
const math = (tex: string): Span => ({ kind: "math", tex });

const depths = (lines: Span[][]) => algorithmLayout(lines).map((line) => line.depth);

describe("algorithmLayout", () => {
    it("nests the lines between an opener and its end", () => {
        expect(
            depths([
                [math("x_T \\sim \\mathcal{N}(0, I)")],
                [bold("for"), text(" "), math("t = T, \\dots, 1"), text(" "), bold("do")],
                [math("z \\sim \\mathcal{N}(0, I)")],
                [bold("for"), text(" "), math("j"), text(" "), bold("do")],
                [text("Load "), math("K_j")],
                [bold("end for")],
                [bold("end for")],
                [bold("return"), text(" "), math("x_0")],
            ]),
        ).toEqual([0, 0, 1, 1, 2, 1, 0, 0]);
    });

    it("closes repeat with until and sets else back by one", () => {
        expect(
            depths([
                [bold("repeat")],
                [bold("if"), text(" cold "), bold("then")],
                [text("heat")],
                [bold("else")],
                [text("wait")],
                [bold("end if")],
                [bold("until"), text(" converged")],
            ]),
        ).toEqual([0, 1, 2, 1, 2, 1, 0]);
    });

    it("doesn't nest a block that ends on its own line", () => {
        expect(
            depths([
                [bold("if"), text(" a "), bold("then"), text(" b "), bold("end if")],
                [text("c")],
            ]),
        ).toEqual([0, 0]);
    });

    it("keeps every line at the margin when the blocks don't pair up", () => {
        expect(depths([[bold("for"), text(" each row")], [text("add it")]])).toEqual([0, 0]);
        expect(depths([[text("a")], [bold("end for")], [text("b")]])).toEqual([0, 0, 0]);
    });

    it("keeps the spans as they are", () => {
        const line = [bold("while"), text(" not converged "), bold("do")];
        expect(algorithmLayout([line, [bold("end while")]])[0]?.spans).toEqual(line);
    });
});
