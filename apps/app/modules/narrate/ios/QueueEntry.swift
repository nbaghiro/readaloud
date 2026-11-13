import AVFoundation

/// A rendered section in the play queue, with its audio open and its timings read.
final class QueueEntry {
    let key: String
    let sectionId: String
    let title: String
    let file: AVAudioFile
    let utterances: [UtteranceTime]
    let durationMs: Int
    var skip: Set<String>

    var sampleRate: Double { file.processingFormat.sampleRate }

    var plan: ItemPlan {
        ItemPlan(utterances: utterances, durationMs: durationMs, skip: skip)
    }

    init(key: String, sectionId: String, title: String, audioFile: String, timingsFile: String, skip: [String]) throws {
        guard FileManager.default.fileExists(atPath: audioFile),
            let data = FileManager.default.contents(atPath: timingsFile)
        else { throw NarrateFailure.missingAudio }
        guard let utterances = try? JSONDecoder().decode([UtteranceTime].self, from: data),
            let file = try? AVAudioFile(forReading: URL(fileURLWithPath: audioFile))
        else { throw NarrateFailure.missingAudio }
        guard file.processingFormat == AudioSink.format else {
            throw NarrateFailure.invalid("This section's audio isn't in the format the player expects.")
        }
        self.key = key
        self.sectionId = sectionId
        self.title = title
        self.file = file
        self.utterances = utterances
        self.durationMs = Timings.ms(frames: file.length, sampleRate: file.processingFormat.sampleRate)
        self.skip = Set(skip)
    }

    func frame(ms: Int) -> AVAudioFramePosition {
        min(Timings.frames(ms: ms, sampleRate: sampleRate), file.length)
    }

    func ms(frame: AVAudioFramePosition) -> Int {
        Timings.ms(frames: frame, sampleRate: sampleRate)
    }

    func utteranceIndex(id: String) -> Int? {
        utterances.firstIndex { $0.id == id }
    }
}
