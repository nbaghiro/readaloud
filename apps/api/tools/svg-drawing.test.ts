import assert from "node:assert/strict";
import { it } from "node:test";
import { standaloneSvg } from "./svg-drawing.ts";

it("adds the namespace and turns foreignObject labels into text", () => {
    const svg = standaloneSvg(
        '<svg width="10" height="10"><g><foreignObject style="font-size:7.36pt;" height="4.46" transform="matrix(1 0 0 -1 0 4.46)" width="4.71"><span><math alttext="200"><mn>200</mn><annotation encoding="application/x-tex">200</annotation></math> &amp; up &#x2212;1</span></foreignObject></g></svg>',
    );
    assert.equal(
        svg,
        '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><g><text x="0" y="4.46" font-size="7.36" font-family="Helvetica, Arial, sans-serif" stroke="none" transform="matrix(1 0 0 -1 0 4.46)">200 &amp; up −1</text></g></svg>\n',
    );
});

it("drops empty labels and keeps an existing namespace", () => {
    const svg = standaloneSvg(
        '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject height="1"><span> </span></foreignObject></svg>',
    );
    assert.equal(
        svg,
        '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>\n',
    );
});
