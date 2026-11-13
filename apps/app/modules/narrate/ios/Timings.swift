import Foundation

/// A word's place in a section's audio and in its utterance's text. Mirrors `WordTiming` in core.
struct WordTime: Codable, Equatable {
    var startMs: Int
    var endMs: Int
    /// UTF-16 offset in the utterance's text, which is how JavaScript strings index.
    var start: Int
    var length: Int
}

/// Mirrors `UtteranceTiming` in core. `endMs` is where the speech ends, before the pause after it.
struct UtteranceTime: Codable, Equatable {
    var id: String
    var startMs: Int
    var endMs: Int
    var words: [WordTime]
}

/// A word marker from the synthesizer, before it's placed in the section.
struct WordMark: Equatable {
    /// The marker's offset as the synthesizer reported it.
    var offset: Int
    var location: Int
    var length: Int
}

enum Timings {
    static func ms(frames: Int64, sampleRate: Double) -> Int {
        Int((Double(frames) * 1000 / sampleRate).rounded())
    }

    static func frames(ms: Int, sampleRate: Double) -> Int64 {
        Int64((Double(ms) * sampleRate / 1000).rounded())
    }

    /// `AVSpeechSynthesisMarker.byteSampleOffset` counts bytes of the voice's audio, as Apple
    /// documents and as measured with the compact and Eloquence voices (4 bytes a frame).
    static func markerFrames(_ offsets: [Int], bytesPerFrame: Int) -> [Int] {
        let size = max(bytesPerFrame, 1)
        return offsets.map { $0 / size }
    }

    /// Places one utterance in the section. `startFrame` and `frameCount` are in the output's
    /// frames; marker offsets are in the synthesizer's, so they're scaled by the two rates.
    static func utterance(
        id: String,
        textLength: Int,
        startFrame: Int64,
        frameCount: Int64,
        marks: [WordMark],
        bytesPerFrame: Int,
        sourceRate: Double,
        outputRate: Double
    ) -> UtteranceTime {
        let startMs = ms(frames: startFrame, sampleRate: outputRate)
        let endMs = ms(frames: startFrame + frameCount, sampleRate: outputRate)
        let offsets = markerFrames(marks.map(\.offset), bytesPerFrame: bytesPerFrame)
        let placed: [(frame: Int64, mark: WordMark)] = zip(offsets, marks)
            .filter { $0.1.length > 0 && $0.1.location >= 0 && $0.1.location < textLength }
            .map { offset, mark in
                let scaled = Int64((Double(offset) * outputRate / sourceRate).rounded())
                return (min(max(scaled, 0), frameCount), mark)
            }
            .sorted { $0.frame < $1.frame || ($0.frame == $1.frame && $0.mark.location < $1.mark.location) }

        var words: [WordTime] = []
        for (index, entry) in placed.enumerated() {
            let wordStart = ms(frames: startFrame + entry.frame, sampleRate: outputRate)
            let wordEnd = index + 1 < placed.count
                ? ms(frames: startFrame + placed[index + 1].frame, sampleRate: outputRate)
                : endMs
            let length = min(entry.mark.length, textLength - entry.mark.location)
            if let last = words.last, last.start == entry.mark.location { continue }
            words.append(
                WordTime(
                    startMs: wordStart,
                    endMs: max(wordEnd, wordStart),
                    start: entry.mark.location,
                    length: length
                ))
        }
        return UtteranceTime(id: id, startMs: startMs, endMs: endMs, words: words)
    }
}
