import type { Document, SentenceRef } from "@readaloud/core/document";
import type { SectionSelection } from "@readaloud/core/library-sync";
import { estimatePage, estimatePageCount, pagePosition } from "@readaloud/core/page-estimate";
import {
    progressFraction,
    sectionWords,
    sentenceNumber,
    timeLeft,
    timeline,
    wordsBefore,
    type Timeline,
} from "@readaloud/core/progress";
import { REFERENCES_SECTION_ID } from "@readaloud/core/reading-order";
import { isSectionOn } from "@readaloud/core/sections";
import { durationMs, formatClock } from "@readaloud/core/timing";
import { useMemo } from "react";
import { playbackTimeline, usePlayback, wordsPerMinute, type PlaybackState } from "./playback.ts";
import type { StripCell } from "./section-strip.tsx";
import { useSettings } from "./settings.ts";

/** "§2 Method", or "Abstract" for a section without a number. */
export function sectionTag(doc: Document, sectionId: string | undefined): string {
    if (sectionId === REFERENCES_SECTION_ID) return "References";
    const section = doc.sections.find((candidate) => candidate.id === sectionId);
    if (section === undefined) return "";
    return section.number === "" ? section.title : `§${section.number} ${section.title}`;
}

export function stripCells(
    doc: Document,
    selection: SectionSelection,
    at: SentenceRef | null,
): StripCell[] {
    const currentIndex =
        at?.sectionId === REFERENCES_SECTION_ID
            ? doc.sections.length
            : doc.sections.findIndex((section) => section.id === at?.sectionId);
    return doc.sections.map((section, index) => ({
        id: section.id,
        short: section.short,
        title: section.title,
        state: !isSectionOn(selection, section.id)
            ? "off"
            : index === currentIndex
              ? "current"
              : index < currentIndex
                ? "done"
                : "todo",
    }));
}

export type ReadingPosition = {
    playback: PlaybackState;
    doc: Document;
    line: Timeline;
    speed: number;
    wpm: number;
    fraction: number;
    elapsedMs: number;
    msLeft: number;
    sectionMsLeft: number;
    page: number;
    pageCount: number;
    /** Where the line being read sits on the page, 0 to 1. */
    pageAt: number;
    section: string;
    sentence: { index: number; count: number } | null;
    cells: StripCell[];
    /** Section starts as fractions of the reading, for the scrubber's ticks. */
    ticks: number[];
    /** "2:41" for each section at the current speed, read or not. */
    times: Map<string, string>;
};

/** Everything the reader, the dock and the player show about where the voice is. */
export function useReadingPosition(): ReadingPosition | null {
    const playback = usePlayback();
    const settings = useSettings();
    const doc = playback.document;
    const line = useMemo(
        () => (doc === null ? null : playbackTimeline(doc, playback.selection, settings.skip)),
        [doc, playback.selection, settings.skip],
    );
    const wpm = wordsPerMinute(settings.voiceId);
    const speed = settings.speed;
    const whole = useMemo(
        () => (doc === null ? null : timeline(doc, {}, settings.skip)),
        [doc, settings.skip],
    );
    const shape = useMemo(() => {
        if (doc === null || line === null || whole === null) return null;
        const times = new Map<string, string>();
        const ticks: number[] = [];
        let running = 0;
        for (const section of doc.sections) {
            times.set(
                section.id,
                formatClock(durationMs(sectionWords(whole, section.id), speed, wpm)),
            );
            if (!isSectionOn(playback.selection, section.id)) continue;
            const words = sectionWords(line, section.id);
            if (running > 0 && line.totalWords > 0) ticks.push(running / line.totalWords);
            running += words;
        }
        return { times, ticks };
    }, [doc, line, whole, playback.selection, speed, wpm]);
    if (doc === null || line === null || shape === null) return null;
    const at = playback.at;
    const left = timeLeft(line, at, speed, wpm, playback.into);
    const heard =
        wordsBefore(line, at) +
        (line.entries.find((entry) => entry.sentenceId === at?.sentenceId)?.words ?? 0) *
            playback.into;
    const fraction = line.totalWords === 0 ? 0 : Math.min(1, heard / line.totalWords);
    const pageCount = Math.max(
        1,
        doc.pageCount ?? playback.item?.pageCount ?? estimatePageCount(whole?.totalWords ?? 0),
    );
    const pageFraction = progressFraction(line, at);
    return {
        playback,
        doc,
        line,
        speed,
        wpm,
        fraction,
        elapsedMs: durationMs(heard, speed, wpm),
        msLeft: left.totalMs,
        sectionMsLeft: left.sectionMs,
        page: estimatePage(pageFraction, pageCount),
        pageCount,
        pageAt: pagePosition(pageFraction, pageCount),
        section: sectionTag(doc, at?.sectionId),
        sentence: sentenceNumber(line, at),
        cells: stripCells(doc, playback.selection, at),
        ticks: shape.ticks,
        times: shape.times,
    };
}
