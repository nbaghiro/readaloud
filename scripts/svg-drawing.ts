/**
 * An inline SVG drawing from a LaTeXML page (TikZ, pgfplots) as a file librsvg can draw. Its labels
 * sit in `<foreignObject>` HTML, which librsvg skips, so each one becomes an SVG `<text>` in the
 * same place.
 */

function decode(text: string): string {
    return text
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
        .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
        .replace(/&amp;/g, "&");
}

function escape(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function attribute(tag: string, name: string): string | null {
    return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
}

function label(open: string, body: string): string {
    const text = decode(
        body
            .replace(/<annotation[^>]*>[\s\S]*?<\/annotation>/g, "")
            .replace(/<annotation-xml[^>]*>[\s\S]*?<\/annotation-xml>/g, "")
            .replace(/<[^>]+>/g, ""),
    )
        .replace(/[\u2061-\u2063\u200b]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    if (text === "") return "";
    const height = attribute(open, "height") ?? "0";
    const transform = attribute(open, "transform");
    const size = /font-size:\s*([\d.]+)pt/.exec(attribute(open, "style") ?? "")?.[1] ?? "8";
    const place = transform === null ? "" : ` transform="${transform}"`;
    return `<text x="0" y="${height}" font-size="${size}" font-family="Helvetica, Arial, sans-serif" stroke="none"${place}>${escape(text)}</text>`;
}

export function standaloneSvg(markup: string): string {
    const labelled = markup.replace(
        /(<foreignObject\b[^>]*>)([\s\S]*?)<\/foreignObject>/g,
        (_, open: string, body: string) => label(open, body),
    );
    const withNamespace = /<svg\b[^>]*\sxmlns=/.test(labelled)
        ? labelled
        : labelled.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    return `<?xml version="1.0" encoding="UTF-8"?>\n${withNamespace}\n`;
}
