import AVFoundation

struct RenderRequest {
    struct Line {
        let id: String
        let text: String
        let pauseAfterMs: Int
    }

    let key: String
    let directory: URL
    let voice: String
    let lines: [Line]
}

struct RenderResult {
    let key: String
    let audioFile: URL
    let timingsFile: URL
    let durationMs: Int
    let utterances: [UtteranceTime]

    var dictionary: [String: Any] {
        [
            "key": key,
            "audioFile": audioFile.path,
            "timingsFile": timingsFile.path,
            "durationMs": durationMs,
            "utterances": utterances.map { utterance in
                [
                    "id": utterance.id,
                    "startMs": utterance.startMs,
                    "endMs": utterance.endMs,
                    "words": utterance.words.map { word in
                        [
                            "startMs": word.startMs, "endMs": word.endMs,
                            "start": word.start, "length": word.length,
                        ]
                    },
                ] as [String: Any]
            },
        ]
    }
}

/// Renders sections with `AVSpeechSynthesizer.write`, one synthesizer per render, into
/// `audio.m4a` and `timings.json` in the request's folder. A folder that already holds a finished
/// render of the same utterances is returned as it is.
final class SectionRenderer {
    private let lock = NSLock()
    private var jobs: [String: RenderJob] = [:]

    func render(
        _ request: RenderRequest, progress: @escaping (Double) -> Void
    ) async throws -> RenderResult {
        let audio = request.directory.appendingPathComponent("audio.m4a")
        let timings = request.directory.appendingPathComponent("timings.json")
        if let cached = Self.cached(request, audio: audio, timings: timings) {
            progress(1)
            return cached
        }
        guard let voice = AVSpeechSynthesisVoice(identifier: request.voice) else {
            throw NarrateFailure.noVoice
        }
        try Self.checkSpace(request)

        let job = RenderJob()
        lock.withLock {
            jobs[request.key]?.cancel()
            jobs[request.key] = job
        }
        defer {
            lock.withLock {
                if jobs[request.key] === job { jobs[request.key] = nil }
            }
        }

        // Each job writes into its own folder and moves it into place when it's done, so a job
        // that's cancelled or fails never touches another job's files for the same key.
        let fileManager = FileManager.default
        let work = request.directory.deletingLastPathComponent().appendingPathComponent(
            ".\(request.directory.lastPathComponent).\(UUID().uuidString)")
        do {
            try fileManager.createDirectory(at: work, withIntermediateDirectories: true)
            let partialAudio = work.appendingPathComponent("audio.m4a")
            let sink = try AudioSink(url: partialAudio)
            var utterances: [UtteranceTime] = []
            for (index, line) in request.lines.enumerated() {
                if job.isCancelled { throw NarrateFailure.cancelled }
                let startFrame = sink.framesWritten
                let spoken = try await job.speak(line.text, voice: voice, into: sink)
                utterances.append(
                    Timings.utterance(
                        id: line.id,
                        textLength: line.text.utf16.count,
                        startFrame: startFrame,
                        frameCount: sink.framesWritten - startFrame,
                        marks: spoken.marks,
                        bytesPerFrame: spoken.bytesPerFrame,
                        sourceRate: spoken.sourceRate,
                        outputRate: AudioSink.sampleRate
                    ))
                try sink.writeSilence(ms: max(line.pauseAfterMs, 0))
                progress(Double(index + 1) / Double(request.lines.count))
            }
            if job.isCancelled { throw NarrateFailure.cancelled }
            sink.close()
            let durationMs = Timings.ms(frames: sink.framesWritten, sampleRate: AudioSink.sampleRate)
            try JSONEncoder().encode(utterances).write(
                to: work.appendingPathComponent("timings.json"))
            try lock.withLock {
                if job.isCancelled { throw NarrateFailure.cancelled }
                try? fileManager.removeItem(at: request.directory)
                try fileManager.moveItem(at: work, to: request.directory)
            }
            return RenderResult(
                key: request.key, audioFile: audio, timingsFile: timings, durationMs: durationMs,
                utterances: utterances)
        } catch {
            try? fileManager.removeItem(at: work)
            if job.isCancelled { throw NarrateFailure.cancelled }
            if let failure = error as? NarrateFailure { throw failure }
            if Self.isOutOfSpace(error) { throw NarrateFailure.lowSpace }
            throw NarrateFailure.renderFailed
        }
    }

    func cancel(key: String) {
        lock.withLock { jobs[key] }?.cancel()
    }

    private static func cached(
        _ request: RenderRequest, audio: URL, timings: URL
    ) -> RenderResult? {
        guard FileManager.default.fileExists(atPath: audio.path),
            let data = try? Data(contentsOf: timings),
            let utterances = try? JSONDecoder().decode([UtteranceTime].self, from: data),
            utterances.map(\.id) == request.lines.map(\.id),
            let file = try? AVAudioFile(forReading: audio)
        else { return nil }
        let durationMs = Timings.ms(frames: file.length, sampleRate: file.processingFormat.sampleRate)
        return RenderResult(
            key: request.key, audioFile: audio, timingsFile: timings, durationMs: durationMs,
            utterances: utterances)
    }

    /// About 6 kB a second at 48 kbps and 15 characters a second of speech, doubled, plus room
    /// for the rest of the phone.
    private static func checkSpace(_ request: RenderRequest) throws {
        let characters = request.lines.reduce(0) { $0 + $1.text.count }
        let needed = Int64(characters) * 800 + 50_000_000
        var probe = request.directory
        while !FileManager.default.fileExists(atPath: probe.path), probe.pathComponents.count > 1 {
            probe = probe.deletingLastPathComponent()
        }
        let values = try? probe.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        if let available = values?.volumeAvailableCapacityForImportantUsage, available < needed {
            throw NarrateFailure.lowSpace
        }
    }

    private static func isOutOfSpace(_ error: Error) -> Bool {
        let nsError = error as NSError
        if nsError.domain == NSCocoaErrorDomain && nsError.code == NSFileWriteOutOfSpaceError {
            return true
        }
        if nsError.domain == NSPOSIXErrorDomain && nsError.code == Int(ENOSPC) { return true }
        return (nsError.userInfo[NSUnderlyingErrorKey] as? Error).map(isOutOfSpace) ?? false
    }
}

/// One render's synthesizer, and the utterance it's working on.
private final class RenderJob: NSObject, AVSpeechSynthesizerDelegate {
    struct Spoken {
        var marks: [WordMark] = []
        var bytesPerFrame = 4
        var sourceRate = AudioSink.sampleRate
    }

    private final class Pending {
        let utterance: AVSpeechUtterance
        let sink: AudioSink
        let continuation: CheckedContinuation<Spoken, Error>
        var watchdog: DispatchSourceTimer?
        var spoken = Spoken()
        var lastActivity = Date()
        var audioDone = false
        var delegateDone = false

        init(
            utterance: AVSpeechUtterance, sink: AudioSink,
            continuation: CheckedContinuation<Spoken, Error>
        ) {
            self.utterance = utterance
            self.sink = sink
            self.continuation = continuation
        }
    }

    private static let stallSeconds = 20.0

    private let synthesizer = AVSpeechSynthesizer()
    private let lock = NSLock()
    private var cancelled = false
    private var current: Pending?

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    var isCancelled: Bool { lock.withLock { cancelled } }

    func cancel() {
        let pending = lock.withLock { () -> Pending? in
            cancelled = true
            return current
        }
        synthesizer.stopSpeaking(at: .immediate)
        if let pending { end(pending, .failure(NarrateFailure.cancelled)) }
    }

    func speak(
        _ text: String, voice: AVSpeechSynthesisVoice, into sink: AudioSink
    ) async throws -> Spoken {
        if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return Spoken() }
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = voice
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate
        utterance.prefersAssistiveTechnologySettings = false

        return try await withCheckedThrowingContinuation { continuation in
            let pending = Pending(utterance: utterance, sink: sink, continuation: continuation)
            let wasCancelled = lock.withLock { () -> Bool in
                if !cancelled { current = pending }
                return cancelled
            }
            if wasCancelled {
                continuation.resume(throwing: NarrateFailure.cancelled)
                return
            }
            let watchdog = DispatchSource.makeTimerSource(queue: .global())
            pending.watchdog = watchdog
            watchdog.schedule(deadline: .now() + 1, repeating: 1)
            watchdog.setEventHandler { [weak self, weak pending, weak watchdog] in
                guard let self, let pending else {
                    watchdog?.cancel()
                    return
                }
                let (live, quiet) = self.lock.withLock {
                    (self.current === pending, Date().timeIntervalSince(pending.lastActivity))
                }
                if !live {
                    watchdog?.cancel()
                } else if quiet > Self.stallSeconds {
                    self.synthesizer.stopSpeaking(at: .immediate)
                    self.end(pending, .failure(NarrateFailure.voiceStalled))
                }
            }
            watchdog.resume()

            synthesizer.write(
                utterance,
                toBufferCallback: { [weak self] buffer in
                    self?.received(buffer, for: pending)
                },
                toMarkerCallback: { [weak self] markers in
                    self?.marked(markers, for: pending)
                })
        }
    }

    private func received(_ buffer: AVAudioBuffer, for pending: Pending) {
        let live = lock.withLock { () -> Bool in
            pending.lastActivity = Date()
            return current === pending
        }
        guard live else { return }
        guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength > 0 else {
            let both = lock.withLock { () -> Bool in
                pending.audioDone = true
                return pending.delegateDone
            }
            finish(pending, after: both ? 0 : 0.3)
            return
        }
        do {
            try pending.sink.write(pcm)
            lock.withLock {
                pending.spoken.sourceRate = pcm.format.sampleRate
                pending.spoken.bytesPerFrame = Int(
                    pcm.format.streamDescription.pointee.mBytesPerFrame)
            }
        } catch {
            synthesizer.stopSpeaking(at: .immediate)
            end(pending, .failure(error))
        }
    }

    private func marked(_ markers: [AVSpeechSynthesisMarker], for pending: Pending) {
        lock.withLock {
            pending.lastActivity = Date()
            for marker in markers where marker.mark == .word {
                pending.spoken.marks.append(
                    WordMark(
                        offset: marker.byteSampleOffset,
                        location: marker.textRange.location,
                        length: marker.textRange.length))
            }
        }
    }

    private func end(_ pending: Pending, _ result: Result<Spoken, Error>) {
        let ours = lock.withLock { () -> Bool in
            guard current === pending else { return false }
            current = nil
            return true
        }
        guard ours else { return }
        pending.watchdog?.cancel()
        pending.continuation.resume(with: result)
    }

    private func finish(_ pending: Pending, after seconds: Double) {
        DispatchQueue.global().asyncAfter(deadline: .now() + seconds) { [weak self] in
            guard let self else { return }
            self.end(pending, .success(self.lock.withLock { pending.spoken }))
        }
    }

    private func pending(for utterance: AVSpeechUtterance) -> Pending? {
        lock.withLock { current?.utterance === utterance ? current : nil }
    }

    /// Word markers arrive here during a write; `toMarkerCallback` stays silent for the system
    /// voices tested, but is kept in case a voice uses it. Duplicates are dropped when timed.
    func speechSynthesizer(
        _ synthesizer: AVSpeechSynthesizer, willSpeak marker: AVSpeechSynthesisMarker,
        utterance: AVSpeechUtterance
    ) {
        if let pending = pending(for: utterance) { marked([marker], for: pending) }
    }

    /// The empty buffer that ends a write can come before the last markers, so the utterance ends
    /// when both have arrived, or a moment after either if the other never does.
    func speechSynthesizer(
        _ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance
    ) {
        guard let pending = pending(for: utterance) else { return }
        let both = lock.withLock { () -> Bool in
            pending.delegateDone = true
            return pending.audioDone
        }
        finish(pending, after: both ? 0 : 0.4)
    }
}
