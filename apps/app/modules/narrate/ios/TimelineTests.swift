import Foundation

enum TimelineTests {
    static func utterance(_ id: String, _ start: Int, _ end: Int, words: [Int] = []) -> UtteranceTime {
        UtteranceTime(
            id: id, startMs: start, endMs: end,
            words: words.enumerated().map { index, at in
                WordTime(startMs: at, endMs: at + 100, start: index * 5, length: 4)
            })
    }

    static let first = ItemPlan(
        utterances: [
            utterance("H", 0, 800),
            utterance("P1", 1600, 3000, words: [1600, 2000, 2500]),
            utterance("C1", 3250, 4000),
            utterance("P2", 4500, 6000),
        ],
        durationMs: 6250, skip: ["C1"])
    static let second = ItemPlan(
        utterances: [utterance("H2", 0, 900), utterance("Q1", 1700, 3000)],
        durationMs: 3250, skip: [])

    static func run() {
        expect(Timeline.playedRanges(first), [0..<3250, 4500..<6250], "a skipped caption is cut")
        var none = first
        none.skip = []
        expect(Timeline.playedRanges(none), [0..<6250], "nothing skipped plays straight through")
        var opening = first
        opening.skip = ["H", "C1"]
        expect(Timeline.playedRanges(opening), [1600..<3250, 4500..<6250], "a skipped opening")
        var all = first
        all.skip = ["H", "P1", "C1", "P2"]
        expect(Timeline.playedRanges(all), [], "everything skipped")

        expect(Timeline.utteranceIndex(first.utterances, atMs: 0), 0, "start")
        expect(Timeline.utteranceIndex(first.utterances, atMs: 1200), 0, "in the pause after")
        expect(Timeline.utteranceIndex(first.utterances, atMs: 1600), 1, "on a start")
        expect(Timeline.utteranceIndex(first.utterances, atMs: 9000), 3, "past the end")
        expect(Timeline.utteranceIndex([], atMs: 10), nil, "no utterances")

        let p1 = first.utterances[1]
        expect(Timeline.wordIndex(p1, atMs: 1500), nil, "before the first word")
        expect(Timeline.wordIndex(p1, atMs: 2100), 1, "inside a word")
        expect(Timeline.wordIndex(p1, atMs: 3100), 2, "the last word holds in the pause")

        expect(Timeline.firstPlayed(first, fromMs: 3500), 4500, "a seek into a skip moves on")
        expect(Timeline.firstPlayed(first, fromMs: 2000), 2000, "a played moment stays")
        expect(Timeline.firstPlayed(first, fromMs: 6300), nil, "past the end")

        expect(Timeline.playedMs(first, before: 4000), 3250, "a skip doesn't count")
        expect(Timeline.playedMs(first, before: 5000), 3750, "after a skip")
        expect(Timeline.ms(first, afterPlayed: 3750), 5000, "back from played time")
        expect(Timeline.ms(first, afterPlayed: 5000), nil, "past the played end")

        let sections = ["S1", "S1", "S2"]
        let parts = [first, first, second]
        expect(Timeline.sectionRun(sections, item: 1), 0..<2, "a section's parts")
        let clock = Timeline.sectionClock(parts, sections: sections, item: 1, ms: 1000)
        expect(clock.elapsedMs, 6000, "elapsed counts the earlier part")
        expect(clock.durationMs, 10000, "duration spans the parts")
        let back = Timeline.sectionPosition(parts, sections: sections, item: 1, elapsedMs: 6000)
        expect(back.item, 1, "a seek lands in the later part")
        expect(back.ms, 1000, "at the same moment")
        let whole = Timeline.sectionClock(
            parts, sections: sections, item: 1, ms: 1000, offsetMs: 30000, sectionMs: 90000)
        expect(whole.elapsedMs, 36000, "elapsed counts the section before the queued parts")
        expect(whole.durationMs, 90000, "duration is the section's estimated length")
        let into = Timeline.sectionPosition(
            parts, sections: sections, item: 1, elapsedMs: 36000, offsetMs: 30000)
        expect(into.item, 1, "a seek with an offset lands in the later part")
        expect(into.ms, 1000, "at the same moment, offset removed")
        let early = Timeline.sectionPosition(
            parts, sections: sections, item: 1, elapsedMs: 1000, offsetMs: 30000)
        expect(early.item, 0, "a seek before the queued audio lands on its start")

        let plans = [first, second]
        func step(_ item: Int, _ u: Int, _ elapsed: Int, _ unit: StepUnit, _ delta: Int) -> Cursor? {
            Timeline.step(plans, from: Cursor(item: item, utterance: u), elapsedMs: elapsed,
                          unit: unit, delta: delta)
        }
        expect(step(0, 1, 0, .sentence, 1), Cursor(item: 0, utterance: 3), "next skips a caption")
        expect(step(0, 3, 0, .sentence, 1), Cursor(item: 1, utterance: 0), "next crosses sections")
        expect(step(1, 1, 0, .sentence, 1), nil, "next at the very end")
        expect(step(0, 3, 400, .sentence, -1), Cursor(item: 0, utterance: 1), "back skips a caption")
        expect(step(0, 3, 2000, .sentence, -1), Cursor(item: 0, utterance: 3), "back restarts")
        expect(step(0, 0, 0, .sentence, -1), Cursor(item: 0, utterance: 0), "back at the start")
        expect(step(1, 0, 100, .sentence, -1), Cursor(item: 0, utterance: 3), "back across sections")
        expect(step(0, 2, 0, .sentence, 1), Cursor(item: 0, utterance: 3), "next from a skip")
        expect(step(0, 2, 0, .sentence, -1), Cursor(item: 0, utterance: 1), "back from a skip")
        expect(step(0, 0, 0, .sentence, 3), Cursor(item: 1, utterance: 0), "several at once")

        expect(step(0, 1, 0, .section, 1), Cursor(item: 1, utterance: 0), "next section")
        expect(step(1, 0, 0, .section, 1), nil, "no next section")
        expect(step(1, 1, 0, .section, -1), Cursor(item: 1, utterance: 0), "back to section start")
        expect(step(1, 0, 3000, .section, -1), Cursor(item: 1, utterance: 0), "restart a section")
        expect(step(1, 0, 200, .section, -1), Cursor(item: 0, utterance: 0), "previous section")
        expect(step(0, 0, 0, .section, -1), Cursor(item: 0, utterance: 0), "back at the first")
        expect(step(0, 1, 0, .sentence, 0), nil, "no move")

        expect(Timeline.clampRate(0.1), 0.5, "rate floor")
        expect(Timeline.clampRate(9), 4, "rate ceiling")
        expect(Timeline.clampRate(1.25), 1.25, "rate inside")
        expect(Timeline.clampRate(.nan), 1, "rate not a number")
    }
}
