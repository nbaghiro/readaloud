import Foundation

/// The parts of a queue the player needs to decide where to go, without any audio.
struct ItemPlan: Equatable {
    var utterances: [UtteranceTime]
    var durationMs: Int
    var skip: Set<String>
}

/// A place in the queue: an item and an utterance in it.
struct Cursor: Equatable {
    var item: Int
    var utterance: Int
}

enum StepUnit: String {
    case sentence
    case section
}

enum Timeline {
    /// How far into a sentence a step back restarts it instead of going to the one before.
    static let restartAfterMs = 1500

    /// The parts of an item that play, in milliseconds, half open. A skipped utterance takes the
    /// pause after it with it, so the sentences either side join with one pause between them.
    static func playedRanges(_ plan: ItemPlan) -> [Range<Int>] {
        var ranges: [Range<Int>] = []
        for (index, utterance) in plan.utterances.enumerated() where !plan.skip.contains(utterance.id) {
            let end = index + 1 < plan.utterances.count
                ? plan.utterances[index + 1].startMs
                : plan.durationMs
            let start = index == 0 ? 0 : utterance.startMs
            guard end > start else { continue }
            if let last = ranges.last, last.upperBound == start {
                ranges[ranges.count - 1] = last.lowerBound..<end
            } else {
                ranges.append(start..<end)
            }
        }
        return ranges
    }

    /// The utterance playing at `ms`: the last one that has started.
    static func utteranceIndex(_ utterances: [UtteranceTime], atMs ms: Int) -> Int? {
        var low = 0
        var high = utterances.count - 1
        var found: Int?
        while low <= high {
            let middle = (low + high) / 2
            if utterances[middle].startMs <= ms {
                found = middle
                low = middle + 1
            } else {
                high = middle - 1
            }
        }
        return found ?? (utterances.isEmpty ? nil : 0)
    }

    /// The word being spoken at `ms`, or the last one spoken while in the pause after it.
    static func wordIndex(_ utterance: UtteranceTime, atMs ms: Int) -> Int? {
        utterance.words.lastIndex { $0.startMs <= ms }
    }

    /// The first played moment at or after `ms` in an item, or nil when nothing after it plays.
    static func firstPlayed(_ plan: ItemPlan, fromMs ms: Int) -> Int? {
        for range in playedRanges(plan) {
            if range.contains(ms) { return ms }
            if range.lowerBound >= ms { return range.lowerBound }
        }
        return nil
    }

    /// Every utterance that plays, in queue order.
    static func played(_ plans: [ItemPlan]) -> [Cursor] {
        plans.enumerated().flatMap { item, plan in
            plan.utterances.enumerated()
                .filter { !plan.skip.contains($0.element.id) }
                .map { Cursor(item: item, utterance: $0.offset) }
        }
    }

    /// Where a step lands, or nil when there's nowhere to go. `elapsedMs` is how long the current
    /// sentence has been heard, in listening time (audio time divided by the rate).
    static func step(
        _ plans: [ItemPlan],
        from cursor: Cursor,
        elapsedMs: Int,
        unit: StepUnit,
        delta: Int
    ) -> Cursor? {
        let all = played(plans)
        guard !all.isEmpty, delta != 0 else { return nil }
        let index = all.firstIndex { !isBefore($0, cursor) } ?? all.count - 1
        let current = all[index]
        let onCurrent = current == cursor

        switch unit {
        case .sentence:
            if delta > 0 {
                let target = (onCurrent ? index : index - 1) + delta
                return target < all.count ? all[target] : nil
            }
            if onCurrent && elapsedMs > restartAfterMs && delta == -1 { return current }
            let target = max(index + delta, 0)
            return all[target]
        case .section:
            let starts = sectionStarts(all)
            let here = starts.lastIndex { !isBefore(cursor, all[$0]) } ?? 0
            if delta > 0 {
                let target = here + delta
                return target < starts.count ? all[starts[target]] : nil
            }
            let atStart = all[starts[here]] == cursor && elapsedMs <= restartAfterMs
            if !atStart && delta == -1 { return all[starts[here]] }
            let target = max(here + (atStart ? delta : delta + 1), 0)
            return all[starts[target]]
        }
    }

    /// Milliseconds that play before `ms` in an item.
    static func playedMs(_ plan: ItemPlan, before ms: Int) -> Int {
        playedRanges(plan).reduce(0) { $0 + max(0, min($1.upperBound, ms) - $1.lowerBound) }
    }

    /// The moment in an item once `played` milliseconds of it have played, or nil past its end.
    static func ms(_ plan: ItemPlan, afterPlayed played: Int) -> Int? {
        var left = max(played, 0)
        for range in playedRanges(plan) {
            if left < range.count { return range.lowerBound + left }
            left -= range.count
        }
        return nil
    }

    /// The queued items around `item` that belong to its section, which is split into parts.
    static func sectionRun(_ sections: [String], item: Int) -> Range<Int> {
        guard sections.indices.contains(item) else { return item..<item }
        var lower = item
        while lower > 0, sections[lower - 1] == sections[item] { lower -= 1 }
        var upper = item + 1
        while upper < sections.count, sections[upper] == sections[item] { upper += 1 }
        return lower..<upper
    }

    /// Time into the section and its length, counting only what plays, for Now Playing.
    /// `offsetMs` is the time in the section before the run's first queued item and `sectionMs`
    /// the section's estimated length, so the clock covers parts that aren't queued.
    static func sectionClock(
        _ plans: [ItemPlan], sections: [String], item: Int, ms: Int, offsetMs: Int = 0,
        sectionMs: Int = 0
    ) -> (elapsedMs: Int, durationMs: Int) {
        let run = sectionRun(sections, item: item)
        var elapsed = offsetMs
        var duration = offsetMs
        for index in run {
            let total = playedMs(plans[index], before: Int.max)
            duration += total
            if index < item { elapsed += total }
            if index == item { elapsed += playedMs(plans[index], before: ms) }
        }
        return (elapsed, max(duration, sectionMs))
    }

    /// Where a time into the section falls: an item and a moment in it. Before the queued audio,
    /// the start of the run's first item; past it, the end of the run's last item.
    static func sectionPosition(
        _ plans: [ItemPlan], sections: [String], item: Int, elapsedMs: Int, offsetMs: Int = 0
    ) -> (item: Int, ms: Int) {
        let run = sectionRun(sections, item: item)
        var left = max(elapsedMs - offsetMs, 0)
        for index in run {
            if let ms = ms(plans[index], afterPlayed: left) { return (index, ms) }
            left -= playedMs(plans[index], before: Int.max)
        }
        let last = max(run.upperBound - 1, 0)
        return (last, plans.indices.contains(last) ? plans[last].durationMs : 0)
    }

    private static func sectionStarts(_ all: [Cursor]) -> [Int] {
        all.indices.filter { $0 == 0 || all[$0].item != all[$0 - 1].item }
    }

    private static func isBefore(_ a: Cursor, _ b: Cursor) -> Bool {
        a.item < b.item || (a.item == b.item && a.utterance < b.utterance)
    }

    static func clampRate(_ rate: Double) -> Float {
        guard rate.isFinite else { return 1 }
        return Float(min(max(rate, 0.5), 4))
    }
}
