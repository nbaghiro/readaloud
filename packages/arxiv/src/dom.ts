import { type ChildNode, type Element, isTag, isText } from "domhandler";
import { parseDocument } from "htmlparser2";

/** Walking the HTML that htmlparser2 parses, in Node and on the phone. */

export type { Element };

export function parseHtml(html: string): Element[] {
    return parseDocument(html).children.filter(isTag);
}

export function parseXml(xml: string): Element[] {
    return parseDocument(xml, { xmlMode: true }).children.filter(isTag);
}

export function classes(element: Element): string[] {
    return (element.attribs["class"] ?? "").split(/\s+/).filter((c) => c !== "");
}

export function hasClass(element: Element, name: string): boolean {
    return classes(element).includes(name);
}

export function elementChildren(element: Element): Element[] {
    return element.children.filter(isTag);
}

/** The first element at or under one of `roots`, depth first, for which `test` holds. */
export function findFirst(
    roots: readonly ChildNode[],
    test: (element: Element) => boolean,
): Element | null {
    for (const node of roots) {
        if (!isTag(node)) continue;
        if (test(node)) return node;
        const found = findFirst(node.children, test);
        if (found !== null) return found;
    }
    return null;
}

/** Every element under `roots` for which `test` holds, not looking inside a match. */
export function findAll(
    roots: readonly ChildNode[],
    test: (element: Element) => boolean,
): Element[] {
    const found: Element[] = [];
    const walk = (nodes: readonly ChildNode[]): void => {
        for (const node of nodes) {
            if (!isTag(node)) continue;
            if (test(node)) found.push(node);
            else walk(node.children);
        }
    };
    walk(roots);
    return found;
}

/** Text content, leaving out elements `skip` rejects. Whitespace is kept as it is. */
export function textContent(node: ChildNode, skip?: (element: Element) => boolean): string {
    if (isText(node)) return node.data;
    if (!isTag(node)) return "";
    if (skip?.(node)) return "";
    return node.children.map((child) => textContent(child, skip)).join("");
}

export function collapse(text: string): string {
    return text.replace(/\s+/g, " ").trim();
}

export function byTag(name: string): (element: Element) => boolean {
    return (element) => element.name === name;
}

export function byClass(name: string): (element: Element) => boolean {
    return (element) => hasClass(element, name);
}
