import type {
    Block,
    Document,
    Section,
    Sentence,
    SentenceRef,
    Span,
} from "@readaloud/core/document";
import type { ReadingSettings, SectionSelection, SkipSettings } from "@readaloud/core/library-sync";
import { isSectionOn } from "@readaloud/core/sections";
import { isSkipped } from "@readaloud/core/skip";
import { texToText } from "@readaloud/core/tex-display";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type ScrollViewInstance,
    type TextLayoutEvent,
    type TextStyle,
} from "react-native";
import { AlgorithmBlock } from "./algorithm-block.tsx";
import { Chip } from "./chip.tsx";
import { Equation } from "./equation.tsx";
import { FigureImage } from "./figure-block.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { hyphenate } from "./hyphenate.ts";
import { MathText } from "./math-text.tsx";
import { readingFaces, readingLineHeight, readingSize } from "./reading-fonts.ts";
import { useReduceMotion } from "./motion.ts";
import { SmallCaps } from "./type.tsx";
import type { Palette } from "./theme.ts";
import { usePalette } from "./use-palette.ts";

/**
 * The typeset page: the title block, numbered section heads in small capitals, justified paragraphs
 * with maths, figures with "Fig. n |" captions, ruled algorithms, skipped sections collapsed to one
 * line, then the footnotes and references. The sentence being read gets the wash and an ink blue
 * underline, the word being spoken turns ink blue, and the page follows the voice about a third of
 * the way down until the person scrolls.
 */

// ---- Reading style ----------------------------------------------------------------------------

export type ReadingStyle = {
    size: number;
    lineHeight: number;
    palette: Palette;
    regular: TextStyle;
    italic: TextStyle;
    bold: TextStyle;
    highlight: ReadingSettings["highlight"];
};

export function readingStyle(settings: ReadingSettings, palette: Palette): ReadingStyle {
    const size = readingSize(settings);
    return {
        size,
        lineHeight: readingLineHeight(settings, size),
        palette,
        ...readingFaces(settings.font),
        highlight: settings.highlight,
    };
}

// ---- Sentences --------------------------------------------------------------------------------

type Word = { span: number; word: number } | null;

type Actions = {
    press: (sentenceId: string) => void;
    hold: (sentenceId: string) => void;
};

const SUPERSCRIPT: Record<string, string> = {
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
};

function footnoteMark(mark: string): string {
    return [...mark].every((char) => SUPERSCRIPT[char] !== undefined)
        ? [...mark].map((char) => SUPERSCRIPT[char]).join("")
        : mark;
}

/** How many characters a sentence draws, to find which line it starts on. */
function shownLength(sentence: Sentence, skips: SkipSettings): number {
    let length = 0;
    for (const span of sentence.spans) {
        if (span.kind === "math") length += texToText(span.tex).length;
        else if (span.kind === "footnoteMark") length += footnoteMark(span.mark).length;
        else if (span.kind === "citation")
            length += skips.citations ? span.text.length : span.text.length + 1;
        else length += span.text.length;
    }
    return length;
}

function SpanText({
    span,
    index,
    style,
    skips,
    word,
    accent,
}: {
    span: Span;
    index: number;
    style: ReadingStyle;
    skips: SkipSettings;
    word: Word;
    accent: boolean;
}): ReactNode {
    const palette = style.palette;
    const lit = accent && word !== null && word.span === index;
    switch (span.kind) {
        case "math":
            return (
                <MathText
                    tex={span.tex}
                    size={style.size}
                    {...(lit ? { color: palette.accent } : {})}
                />
            );
        case "citation":
            if (!skips.citations) {
                return <Text style={lit ? { color: palette.accent } : null}>{span.text}</Text>;
            }
            // Nested text, not the raised `SkippedCitation`: an inline view would break the line
            // measuring that follow scroll relies on, the sentence's long press and VoiceOver.
            return (
                <Text
                    style={[styles.citation, { fontSize: style.size * 0.58, color: palette.skip }]}
                >
                    {span.text}
                </Text>
            );
        case "footnoteMark":
            return (
                <Text style={[styles.mark, { fontSize: style.size * 0.7, color: palette.skip }]}>
                    {footnoteMark(span.mark)}
                </Text>
            );
        default: {
            const face =
                span.kind === "emphasis"
                    ? span.style === "italic"
                        ? style.italic
                        : style.bold
                    : span.kind === "code"
                      ? { fontFamily: FONT.mono, fontSize: style.size * 0.8 }
                      : null;
            const shown = span.kind === "code" ? span.text : hyphenate(span.text);
            if (!accent || word === null || word.span !== index) {
                return <Text style={face}>{shown}</Text>;
            }
            const pieces = shown.split(/(\s+)/);
            const wordNumbers = pieces.map(
                (piece, i) =>
                    pieces.slice(0, i).filter((before) => before.trim() !== "").length -
                    (piece.trim() === "" ? 1 : 0),
            );
            return (
                <Text style={face}>
                    {pieces.map((piece, i) =>
                        piece.trim() !== "" && wordNumbers[i] === word.word ? (
                            <Text key={i} style={{ color: palette.accent }}>
                                {piece}
                            </Text>
                        ) : (
                            piece
                        ),
                    )}
                </Text>
            );
        }
    }
}

function SentenceText({
    sentence,
    style,
    skips,
    current,
    word,
    actions,
}: {
    sentence: Sentence;
    style: ReadingStyle;
    skips: SkipSettings;
    current: boolean;
    word: Word;
    actions: Actions;
}) {
    const marked = current && style.highlight !== "off";
    return (
        <Text
            onPress={() => actions.press(sentence.id)}
            onLongPress={() => actions.hold(sentence.id)}
            style={
                marked
                    ? {
                          backgroundColor: style.palette.wash,
                          textDecorationLine: "underline",
                          textDecorationColor: style.palette.accent,
                      }
                    : null
            }
        >
            {sentence.spans.map((span, index) => (
                <SpanText
                    key={index}
                    span={span}
                    index={index}
                    style={style}
                    skips={skips}
                    word={current ? word : null}
                    accent={current && style.highlight === "word"}
                />
            ))}
        </Text>
    );
}

// ---- Measuring where sentences sit ------------------------------------------------------------

type Lines = { lines: { y: number; length: number }[]; starts: Map<string, number> };

/**
 * Moves a scroll target down to the top of the next line (or row, for figures and equations), so
 * no line is cut through under the running head: the line's own leading gives it room.
 */
function snapToLine(
    layout: { rows: Map<string, number>; lines: Map<string, Lines> },
    y: number,
): number {
    let best = Number.POSITIVE_INFINITY;
    const consider = (top: number) => {
        if (top >= y && top < best) best = top;
    };
    for (const [key, rowY] of layout.rows) {
        if (!key.includes(":")) consider(rowY);
    }
    for (const [key, text] of layout.lines) {
        const [row, item] = key.split(":");
        let base = layout.rows.get(row ?? key) ?? 0;
        if (item !== undefined) base += layout.rows.get(key) ?? 0;
        for (const line of text.lines) consider(base + line.y);
    }
    if (!Number.isFinite(best)) return y;
    return best;
}

type Measure = {
    row: (key: string, y: number) => void;
    lines: (key: string, lines: Lines) => void;
};

function useLines(key: string, starts: Map<string, number>, measure: Measure) {
    return useCallback(
        (event: TextLayoutEvent) => {
            measure.lines(key, {
                lines: event.nativeEvent.lines.map((line) => ({
                    y: line.y,
                    length: line.text.length,
                })),
                starts,
            });
        },
        [key, starts, measure],
    );
}

// ---- Rows -------------------------------------------------------------------------------------

type RowProps = {
    style: ReadingStyle;
    skips: SkipSettings;
    current: string | null;
    word: Word;
    actions: Actions;
    measure: Measure;
};

const INDENT = "  ";

const ParagraphRow = memo(function ParagraphRow({
    rowKey,
    sentences,
    indent,
    style,
    skips,
    current,
    word,
    actions,
    measure,
}: RowProps & { rowKey: string; sentences: readonly Sentence[]; indent: boolean }) {
    const starts = useMemo(() => {
        const map = new Map<string, number>();
        let offset = indent ? INDENT.length : 0;
        for (const sentence of sentences) {
            map.set(sentence.id, offset);
            offset += shownLength(sentence, skips) + 1;
        }
        return map;
    }, [sentences, indent, skips]);
    const onTextLayout = useLines(rowKey, starts, measure);
    return (
        <Text
            onTextLayout={onTextLayout}
            style={[
                style.regular,
                styles.paragraph,
                { fontSize: style.size, lineHeight: style.lineHeight, color: style.palette.ink },
            ]}
        >
            {indent ? INDENT : ""}
            {sentences.map((sentence, index) => (
                <Text key={sentence.id}>
                    {index > 0 ? " " : ""}
                    <SentenceText
                        sentence={sentence}
                        style={style}
                        skips={skips}
                        current={current === sentence.id}
                        word={word}
                        actions={actions}
                    />
                </Text>
            ))}
        </Text>
    );
});

function SubheadRow({
    number,
    sentence,
    style,
    skips,
    current,
    actions,
}: RowProps & { number: string; sentence: Sentence }) {
    const palette = style.palette;
    return (
        <Text
            onPress={() => actions.press(sentence.id)}
            style={[
                styles.subhead,
                { color: palette.ink },
                current === sentence.id && style.highlight !== "off"
                    ? { backgroundColor: palette.wash }
                    : null,
            ]}
        >
            {number !== "" ? <Text style={{ color: palette.accent }}>{number} </Text> : null}
            {sentence.spans.map((span, index) => (
                <SpanText
                    key={index}
                    span={span}
                    index={index}
                    style={{ ...style, size: 15 }}
                    skips={skips}
                    word={null}
                    accent={false}
                />
            ))}
        </Text>
    );
}

function ListRow({
    ordered,
    items,
    ...props
}: RowProps & { rowKey: string; ordered: boolean; items: readonly Sentence[][] }) {
    const style = props.style;
    return (
        <View style={styles.list}>
            {items.map((sentences, index) => (
                <View
                    key={index}
                    style={styles.listItem}
                    onLayout={(event) =>
                        props.measure.row(`${props.rowKey}:${index}`, event.nativeEvent.layout.y)
                    }
                >
                    <Text
                        style={[
                            style.regular,
                            styles.bullet,
                            {
                                fontSize: style.size,
                                lineHeight: style.lineHeight,
                                color: style.palette.ink3,
                            },
                        ]}
                    >
                        {ordered ? `${index + 1}.` : "•"}
                    </Text>
                    <View style={styles.listText}>
                        <ParagraphRow
                            {...props}
                            rowKey={`${props.rowKey}:${index}`}
                            sentences={sentences}
                            indent={false}
                        />
                    </View>
                </View>
            ))}
        </View>
    );
}

/** "Figure 2" as "Fig. 2 |", "Table 1" as "Table 1 |". */
function captionLabel(label: string): string {
    return `${label.replace(/^Figure\b/, "Fig.")} |`;
}

function CaptionText({
    label,
    sentences,
    style,
    skips,
    current,
    actions,
}: RowProps & { label: string; sentences: readonly Sentence[] }) {
    const palette = style.palette;
    const skipped =
        sentences.length > 0 && sentences.every((sentence) => isSkipped(sentence, skips));
    if (label === "" && sentences.length === 0) return null;
    return (
        <Text style={[styles.caption, { color: palette.ink2 }]}>
            {label === "" ? null : (
                <Text style={[styles.captionLabel, { color: palette.ink }]}>
                    {captionLabel(label)}
                </Text>
            )}
            {sentences.map((sentence, i) => {
                const lit = !skipped && current === sentence.id && style.highlight !== "off";
                return (
                    <Text
                        key={sentence.id}
                        {...(skipped ? {} : { onPress: () => actions.press(sentence.id) })}
                        onLongPress={() => actions.hold(sentence.id)}
                        style={lit ? { backgroundColor: palette.wash } : null}
                    >
                        {label === "" && i === 0 ? "" : " "}
                        {sentence.spans.map((span, index) => (
                            <SpanText
                                key={index}
                                span={span}
                                index={index}
                                style={{ ...style, size: 13 }}
                                skips={skips}
                                word={null}
                                accent={false}
                            />
                        ))}
                    </Text>
                );
            })}
            {skipped ? (
                <Text style={[styles.captionSkipped, { color: palette.ink3 }]}>
                    {" "}
                    (caption skipped)
                </Text>
            ) : null}
        </Text>
    );
}

function TableRow({ block, ...props }: RowProps & { block: Extract<Block, { type: "table" }> }) {
    const palette = props.style.palette;
    const lit = props.current === block.announcement.id && props.style.highlight !== "off";
    return (
        <View style={styles.figure}>
            <View
                style={[
                    styles.table,
                    { borderColor: palette.rule },
                    lit ? { backgroundColor: palette.wash } : null,
                ]}
            >
                <Text
                    onPress={() => props.actions.press(block.announcement.id)}
                    style={[styles.tableNote, { color: palette.ink3 }]}
                >
                    {block.label}, announced, not read cell by cell.
                </Text>
                <View>
                    {block.rows.slice(0, 40).map((row, r) => (
                        <View
                            key={r}
                            style={[
                                styles.tableRow,
                                r > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                            ]}
                        >
                            {row.map((cell, c) => (
                                <Text
                                    key={c}
                                    numberOfLines={3}
                                    style={[
                                        styles.cell,
                                        r === 0 && styles.headCell,
                                        { color: r === 0 ? palette.ink : palette.ink2 },
                                    ]}
                                >
                                    {cell.map((span) =>
                                        span.kind === "math"
                                            ? texToText(span.tex)
                                            : span.kind === "footnoteMark"
                                              ? ""
                                              : span.text,
                                    )}
                                </Text>
                            ))}
                        </View>
                    ))}
                </View>
            </View>
            <CaptionText {...props} label={block.label} sentences={block.caption} />
        </View>
    );
}

const BlockRow = memo(function BlockRow({
    block,
    indent,
    ...props
}: RowProps & { block: Block; indent: boolean }) {
    switch (block.type) {
        case "paragraph":
            return (
                <ParagraphRow
                    {...props}
                    rowKey={block.id}
                    sentences={block.sentences}
                    indent={indent}
                />
            );
        case "heading":
            return <SubheadRow {...props} number={block.number} sentence={block.sentence} />;
        case "equation":
            return (
                <Equation
                    tex={block.tex}
                    number={block.number}
                    size={props.style.size}
                    current={props.current === block.sentence.id && props.style.highlight !== "off"}
                    onPress={() => props.actions.press(block.sentence.id)}
                    onLongPress={() => props.actions.hold(block.sentence.id)}
                />
            );
        case "figure":
            return (
                <View style={styles.figure}>
                    {block.image !== null ? (
                        <FigureImage image={block.image} label={block.label} />
                    ) : null}
                    <CaptionText {...props} label={block.label} sentences={block.caption} />
                </View>
            );
        case "table":
            return <TableRow {...props} block={block} />;
        case "algorithm":
        case "code":
            return (
                <AlgorithmBlock
                    label={block.type === "algorithm" ? block.label : "Code"}
                    title={block.type === "algorithm" ? block.title : (block.language ?? "")}
                    lines={block.lines}
                    layout={block.type === "algorithm" ? block.layout : undefined}
                    code={block.type === "code"}
                    current={
                        props.current === block.announcement.id && props.style.highlight !== "off"
                    }
                    onPress={() => props.actions.press(block.announcement.id)}
                    onLongPress={() => props.actions.hold(block.announcement.id)}
                />
            );
        case "list":
            return (
                <ListRow {...props} rowKey={block.id} ordered={block.ordered} items={block.items} />
            );
    }
});

function SectionHead({
    section,
    on,
    time,
    style,
    current,
    actions,
}: {
    section: Section;
    on: boolean;
    time: string;
    style: ReadingStyle;
    current: boolean;
    actions: Actions;
}) {
    const palette = style.palette;
    return (
        <View
            style={[
                styles.sectionHead,
                current && style.highlight !== "off" ? { backgroundColor: palette.wash } : null,
            ]}
        >
            {section.number !== "" ? (
                <Text style={[styles.sectionNumber, { color: palette.accent }]}>
                    {section.number}
                </Text>
            ) : null}
            <Text
                onPress={on ? () => actions.press(section.heading.id) : undefined}
                style={styles.sectionTitle}
                numberOfLines={2}
            >
                <SmallCaps size={15} weight="semibold">
                    {section.title}
                </SmallCaps>
            </Text>
            <Text style={[styles.sectionTime, { color: palette.ink3 }]}>
                {on ? time : "skipped"}
            </Text>
        </View>
    );
}

// ---- The page ---------------------------------------------------------------------------------

type Row =
    | { kind: "title"; key: string }
    | { kind: "section"; key: string; section: Section; on: boolean }
    | { kind: "skipped"; key: string; section: Section }
    | { kind: "block"; key: string; block: Block; indent: boolean }
    | { kind: "footnotes"; key: string }
    | { kind: "references"; key: string };

function buildRows(doc: Document, selection: SectionSelection, titled: boolean): Row[] {
    const rows: Row[] = titled ? [{ kind: "title", key: "title" }] : [];
    for (const section of doc.sections) {
        const on = isSectionOn(selection, section.id);
        rows.push({ kind: "section", key: `sec:${section.id}`, section, on });
        if (!on) {
            rows.push({ kind: "skipped", key: `off:${section.id}`, section });
            continue;
        }
        let previous: Block["type"] | null = null;
        for (const block of section.blocks) {
            rows.push({
                kind: "block",
                key: block.id,
                block,
                indent: block.type === "paragraph" && previous === "paragraph",
            });
            previous = block.type;
        }
    }
    if (doc.footnotes.length > 0) rows.push({ kind: "footnotes", key: "footnotes" });
    if (doc.references.length > 0) rows.push({ kind: "references", key: "references" });
    return rows;
}

/** The row a sentence is drawn in. */
function rowOf(doc: Document, sentenceId: string, blockId: string, sectionId: string): string {
    if (/^F\d/.test(sentenceId)) return "footnotes";
    if (/^R\d/.test(sentenceId)) return "references";
    const section = doc.sections.find((candidate) => candidate.id === sectionId);
    if (section?.heading.id === sentenceId) return `sec:${sectionId}`;
    return blockId;
}

export function ReaderPage({
    doc,
    kicker,
    authors,
    at,
    word,
    playing,
    selection,
    settings,
    times,
    onSentence,
    onHold,
    onInclude,
    titled = true,
}: {
    doc: Document;
    kicker: string;
    authors: string;
    at: SentenceRef | null;
    word: Word;
    playing: boolean;
    selection: SectionSelection;
    settings: ReadingSettings;
    /** "2:41" per section id. */
    times: ReadonlyMap<string, string>;
    onSentence: (sentenceId: string) => void;
    onHold: (sentenceId: string) => void;
    onInclude: (sectionId: string) => void;
    /** False for a page without the title block, such as onboarding's sample. */
    titled?: boolean;
}) {
    const palette = usePalette();
    const reduceMotion = useReduceMotion();
    const { height: screenHeight } = useWindowDimensions();
    const style = useMemo(() => readingStyle(settings, palette), [settings, palette]);
    const skips = settings.skip;
    const rows = useMemo(() => buildRows(doc, selection, titled), [doc, selection, titled]);

    const handlers = useRef({ onSentence, onHold });
    useEffect(() => {
        handlers.current = { onSentence, onHold };
    }, [onSentence, onHold]);
    const actions = useMemo<Actions>(
        () => ({
            press: (id) => handlers.current.onSentence(id),
            hold: (id) => handlers.current.onHold(id),
        }),
        [],
    );

    const scroll = useRef<ScrollViewInstance>(null);
    const layout = useRef({ rows: new Map<string, number>(), lines: new Map<string, Lines>() });
    const [viewport, setViewport] = useState(screenHeight * 0.6);
    const [follow, setFollow] = useState(true);
    const [measured, setMeasured] = useState(0);
    const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
    const measure = useMemo<Measure>(
        () => ({
            row: (key, y) => {
                layout.current.rows.set(key, y);
                if (settle.current !== null) clearTimeout(settle.current);
                settle.current = setTimeout(() => setMeasured((n) => n + 1), 80);
            },
            lines: (key, lines) => {
                layout.current.lines.set(key, lines);
            },
        }),
        [],
    );
    useEffect(
        () => () => {
            if (settle.current !== null) clearTimeout(settle.current);
        },
        [],
    );

    const currentRow = at === null ? null : rowOf(doc, at.sentenceId, at.blockId, at.sectionId);

    const targetY = useCallback((): number | null => {
        if (at === null || currentRow === null) return null;
        let rowY = layout.current.rows.get(currentRow);
        if (rowY === undefined) return null;
        let text = layout.current.lines.get(currentRow);
        if (text === undefined) {
            // A list keeps lines per item, each placed within the list.
            for (const [key, lines] of layout.current.lines) {
                if (key.startsWith(`${currentRow}:`) && lines.starts.has(at.sentenceId)) {
                    text = lines;
                    rowY += layout.current.rows.get(key) ?? 0;
                    break;
                }
            }
        }
        let lineY = 0;
        const start = text?.starts.get(at.sentenceId);
        if (text !== undefined && start !== undefined) {
            let seen = 0;
            for (const line of text.lines) {
                if (seen + line.length > start) {
                    lineY = line.y;
                    break;
                }
                seen += line.length;
                lineY = line.y;
            }
        }
        return snapToLine(layout.current, Math.max(0, rowY + lineY - viewport * 0.32));
    }, [at, currentRow, viewport]);

    const placed = useRef(false);
    useEffect(() => {
        if (!follow) return;
        const y = targetY();
        if (y === null) return;
        scroll.current?.scrollTo({ y, animated: placed.current && !reduceMotion });
        placed.current = true;
    }, [targetY, follow, measured, reduceMotion]);

    const backToCurrent = () => {
        setFollow(true);
        const y = targetY();
        if (y !== null) scroll.current?.scrollTo({ y, animated: !reduceMotion });
    };

    const rowProps = (key: string): RowProps => ({
        style,
        skips,
        current: currentRow === key ? (at?.sentenceId ?? null) : null,
        word: currentRow === key ? word : null,
        actions,
        measure,
    });

    return (
        <View
            style={styles.page}
            onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
        >
            <ScrollView
                ref={scroll}
                style={styles.scroll}
                contentContainerStyle={styles.content}
                onScrollBeginDrag={() => {
                    if (playing) setFollow(false);
                }}
                scrollEventThrottle={64}
            >
                {rows.map((row) => (
                    <View
                        key={row.key}
                        onLayout={(event) => measure.row(row.key, event.nativeEvent.layout.y)}
                    >
                        {renderRow(row)}
                    </View>
                ))}
            </ScrollView>
            {!follow && playing ? (
                <View style={styles.followWrap} pointerEvents="box-none">
                    <Chip
                        label="Back to the current sentence"
                        icon="chevD"
                        selected
                        onPress={backToCurrent}
                        style={styles.followChip}
                    />
                </View>
            ) : null}
        </View>
    );

    function renderRow(row: Row): ReactNode {
        switch (row.kind) {
            case "title":
                return (
                    <View style={[styles.title, { borderBottomColor: palette.rule }]}>
                        <Text style={[styles.kicker, { color: palette.accent }]}>
                            {kicker.toUpperCase()}
                        </Text>
                        <Text style={[styles.titleText, { color: palette.ink }]}>{doc.title}</Text>
                        <Text style={[styles.authors, { color: palette.ink2 }]}>{authors}</Text>
                    </View>
                );
            case "section":
                return (
                    <SectionHead
                        section={row.section}
                        on={row.on}
                        time={times.get(row.section.id) ?? ""}
                        style={style}
                        current={at?.sentenceId === row.section.heading.id}
                        actions={actions}
                    />
                );
            case "skipped":
                return (
                    <Text
                        accessibilityRole="button"
                        onPress={() => onInclude(row.section.id)}
                        style={[styles.skipped, { color: palette.ink3 }]}
                    >
                        {row.section.title} is skipped. Tap to include it.
                    </Text>
                );
            case "block":
                return <BlockRow {...rowProps(row.key)} block={row.block} indent={row.indent} />;
            case "footnotes":
                return (
                    <View style={[styles.footnotes, { borderTopColor: palette.rule }]}>
                        {doc.footnotes.map((footnote) => (
                            <Text
                                key={footnote.id}
                                style={[
                                    styles.footnote,
                                    { color: skips.footnotes ? palette.skip : palette.ink2 },
                                ]}
                            >
                                <Text>{footnoteMark(footnote.mark)} </Text>
                                {footnote.sentences.map((sentence) => (
                                    <Text key={sentence.id}>
                                        <SentenceText
                                            sentence={sentence}
                                            style={{ ...style, size: 12.5 }}
                                            skips={skips}
                                            current={at?.sentenceId === sentence.id}
                                            word={null}
                                            actions={actions}
                                        />{" "}
                                    </Text>
                                ))}
                            </Text>
                        ))}
                    </View>
                );
            case "references":
                return (
                    <View>
                        <View style={styles.sectionHead}>
                            <Text style={styles.sectionTitle}>
                                <SmallCaps size={15} weight="semibold">
                                    References
                                </SmallCaps>
                            </Text>
                            <Text style={[styles.sectionTime, { color: palette.ink3 }]}>
                                {skips.references ? "skipped" : "read aloud"}
                            </Text>
                        </View>
                        {doc.references.map((reference, index) => (
                            <View key={reference.id} style={styles.reference}>
                                <Text style={[styles.referenceNumber, { color: palette.skip }]}>
                                    {index + 1}.
                                </Text>
                                <Text
                                    style={[
                                        styles.referenceText,
                                        { color: skips.references ? palette.skip : palette.ink2 },
                                    ]}
                                >
                                    <SentenceText
                                        sentence={reference.sentence}
                                        style={{ ...style, size: 12.5 }}
                                        skips={skips}
                                        current={at?.sentenceId === reference.sentence.id}
                                        word={null}
                                        actions={actions}
                                    />
                                </Text>
                            </View>
                        ))}
                    </View>
                );
        }
    }
}

const styles = StyleSheet.create({
    page: { flex: 1 },
    scroll: { flex: 1 },
    content: { paddingTop: 10, paddingHorizontal: 22, paddingBottom: 48 },
    title: { alignItems: "center", borderBottomWidth: 1, paddingBottom: 12, marginBottom: 12 },
    // Public Sans has no small capitals, so the kicker is set in small upright capitals.
    kicker: { fontFamily: FONT.sansMedium, fontSize: 10.5, letterSpacing: 0.8 },
    titleText: {
        fontFamily: FONT.serifMedium,
        fontSize: 23,
        lineHeight: 27.6,
        textAlign: "center",
        marginVertical: 6,
    },
    authors: { ...SERIF_ITALIC, fontSize: 15, textAlign: "center" },
    sectionHead: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 8,
        marginTop: 14,
        marginBottom: 6,
    },
    sectionNumber: { fontFamily: FONT.serifSemiBold, fontSize: 15 },
    sectionTitle: { flexShrink: 1 },
    sectionTime: { marginLeft: "auto", fontFamily: FONT.sansMedium, fontSize: 12 },
    subhead: {
        fontFamily: FONT.serifMediumItalic,
        fontStyle: "italic",
        fontSize: 15,
        lineHeight: 20,
        marginTop: 10,
        marginBottom: 6,
    },
    paragraph: { textAlign: "justify", marginBottom: 6 },
    citation: {
        fontFamily: FONT.sansMedium,
        textDecorationLine: "line-through",
    },
    mark: { fontFamily: FONT.sans },
    figure: { marginBottom: 4 },
    caption: {
        fontFamily: FONT.sans,
        fontSize: 13,
        lineHeight: 18.9,
        marginTop: 2,
        marginBottom: 10,
    },
    captionLabel: { fontFamily: FONT.sansSemiBold },
    captionSkipped: { ...SERIF_ITALIC },
    table: { borderTopWidth: 1.5, borderBottomWidth: 1.5, marginTop: 6, marginBottom: 4 },
    tableNote: { ...SERIF_ITALIC, fontSize: 13.5, paddingVertical: 3 },
    tableRow: { flexDirection: "row", paddingVertical: 3 },
    cell: { flex: 1, fontFamily: FONT.sans, fontSize: 11, lineHeight: 14, paddingRight: 4 },
    headCell: { fontFamily: FONT.sansSemiBold },
    list: { marginBottom: 6 },
    listItem: { flexDirection: "row", gap: 8 },
    bullet: { width: 22, textAlign: "right" },
    listText: { flex: 1 },
    skipped: { ...SERIF_ITALIC, fontSize: 15, paddingTop: 2, paddingBottom: 8 },
    footnotes: { borderTopWidth: 1, paddingTop: 8, marginTop: 14, gap: 4 },
    footnote: { fontFamily: FONT.sans, fontSize: 12.5, lineHeight: 18 },
    reference: { flexDirection: "row", gap: 6, marginBottom: 6 },
    referenceNumber: {
        fontFamily: FONT.sans,
        fontSize: 12.5,
        lineHeight: 18.75,
        width: 26,
        textAlign: "right",
    },
    referenceText: { flex: 1, fontFamily: FONT.sans, fontSize: 12.5, lineHeight: 18.75 },
    followChip: { alignSelf: "center" },
    followWrap: { position: "absolute", left: 0, right: 0, bottom: 14, alignItems: "center" },
});
