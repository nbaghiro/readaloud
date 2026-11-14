import AVFoundation
import UIKit

/// What `getStatus` returns, readable from the JavaScript thread while the player runs on main.
final class StatusBox {
    private let lock = NSLock()
    private var snapshot: [String: Any] = ["state": "idle", "rate": 1.0]

    var value: [String: Any] {
        get { lock.withLock { snapshot } }
        set { lock.withLock { snapshot = newValue } }
    }
}

/// Plays a queue of rendered sections through `AVAudioEngine`, with an `AVAudioUnitTimePitch` so
/// the rate goes from 0.5 to 4 with the pitch kept. Everything here runs on the main queue.
final class Player {
    private struct Position: Equatable {
        var item: Int
        var frame: AVAudioFramePosition
    }

    /// A stretch of one item's audio handed to the player node, and where it starts in the node's
    /// own timeline, which restarts at zero each time the queue is scheduled.
    private struct Scheduled {
        var item: Int
        var fileStart: AVAudioFramePosition
        var count: AVAudioFramePosition
        var playerStart: AVAudioFramePosition
    }

    private enum State: String {
        case idle, loading, playing, paused, ended
    }

    var emit: (String, [String: Any]) -> Void = { _, _ in }

    private var engine = AVAudioEngine()
    private var node = AVAudioPlayerNode()
    private var timePitch = AVAudioUnitTimePitch()
    private var sampleNode = AVAudioPlayerNode()
    private var sampleFormat = AudioSink.format
    private let nowPlaying = NowPlaying()

    private var queue: [QueueEntry] = []
    private var meta = NowPlayingMeta(title: "", artist: "", artworkFile: nil)
    private var state = State.idle
    private var rate: Float = 1
    private var anchor = Position(item: 0, frame: 0)
    private var lastKnown = Position(item: 0, frame: 0)
    private var scheduled: [Scheduled] = []
    private var scheduledFrames: AVAudioFramePosition = 0
    private var generation = 0
    private var ticker: Timer?
    private var lastProgressAt: CFTimeInterval = 0
    private var reported: (item: Int, utterance: Int?, word: Int?)?
    private var resumeAfterInterruption = false
    /// With nothing on screen, the ticker slows down and reports sentences only.
    private var inBackground = false
    private var observers: [NSObjectProtocol] = []

    private let statusBox: StatusBox

    init(status: StatusBox) {
        statusBox = status
        buildEngine()
        observeSession()
        nowPlaying.handler = { [weak self] action in self?.remote(action) ?? false }
    }

    deinit {
        observers.forEach(NotificationCenter.default.removeObserver)
    }

    // MARK: Queue

    func load(
        _ entries: [QueueEntry], startKey: String, startUtterance: String?, rate: Double,
        meta: NowPlayingMeta, autoplay: Bool
    ) throws {
        guard let item = entries.firstIndex(where: { $0.key == startKey }) else {
            throw NarrateFailure.notInQueue
        }
        halt()
        sampleNode.stop()
        queue = entries
        self.meta = meta
        self.rate = Timeline.clampRate(rate)
        timePitch.rate = self.rate
        setState(.loading, reason: "user")

        let entry = entries[item]
        let startMs = startUtterance.flatMap(entry.utteranceIndex).map { entry.utterances[$0].startMs } ?? 0
        anchor = normalised(Position(item: item, frame: entry.frame(ms: startMs)))
        lastKnown = anchor
        reported = nil

        try activateSession()
        nowPlaying.enable()
        report(anchor)
        if autoplay {
            try play(reason: "user")
        } else {
            setState(.paused, reason: "user")
            updateNowPlaying()
        }
    }

    func append(_ entries: [QueueEntry]) {
        guard !entries.isEmpty else { return }
        let first = queue.count
        queue.append(contentsOf: entries)
        if anchor.item >= first {
            anchor = normalised(Position(item: first, frame: 0))
        }
        if state == .playing {
            schedule(items: first..<queue.count, startFrame: 0)
        }
        updateStatus()
    }

    func setSkips(key: String, skip: [String]) {
        for entry in queue where entry.key == key {
            entry.skip = Set(skip)
        }
        if state == .playing {
            restart(at: normalised(position()))
        } else if anchor.item < queue.count {
            anchor = normalised(anchor)
        }
    }

    func stop() {
        halt()
        sampleNode.stop()
        engine.stop()
        queue = []
        anchor = Position(item: 0, frame: 0)
        lastKnown = anchor
        reported = nil
        stopTicker()
        nowPlaying.clear()
        nowPlaying.disable()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        setState(.idle, reason: "user")
    }

    // MARK: Transport

    func play(reason: String) throws {
        guard !queue.isEmpty else { throw NarrateFailure.nothingLoaded }
        if state == .playing { return }
        // Played to the end: the app decides whether to start over or wait for the next part.
        anchor = normalised(anchor)
        guard anchor.item < queue.count else { throw NarrateFailure.nothingLoaded }
        sampleNode.stop()
        try activateSession()
        do {
            if !engine.isRunning { try engine.start() }
        } catch {
            throw NarrateFailure.audioBusy
        }
        restart(at: anchor)
        setState(.playing, reason: reason)
        startTicker()
        updateNowPlaying()
    }

    func pause(reason: String) {
        guard state == .playing else { return }
        let at = position()
        halt()
        anchor = at
        lastKnown = at
        engine.pause()
        stopTicker()
        setState(.paused, reason: reason)
        report(at)
        updateNowPlaying()
    }

    func seek(key: String, utteranceId: String) throws {
        guard let item = queue.firstIndex(where: { $0.key == key }),
            let index = queue[item].utteranceIndex(id: utteranceId)
        else { throw NarrateFailure.notInQueue }
        let entry = queue[item]
        go(to: normalised(Position(item: item, frame: entry.frame(ms: entry.utterances[index].startMs))))
    }

    func step(unit: StepUnit, delta: Int) throws {
        guard !queue.isEmpty else { throw NarrateFailure.nothingLoaded }
        let plans = queue.map(\.plan)
        let at = position()
        if at.item >= queue.count {
            guard delta < 0, let last = Timeline.played(plans).last else { return }
            go(to: startOf(last))
            return
        }
        let entry = queue[at.item]
        let ms = entry.ms(frame: at.frame)
        let index = Timeline.utteranceIndex(entry.utterances, atMs: ms) ?? 0
        let started = entry.utterances.indices.contains(index) ? entry.utterances[index].startMs : 0
        let elapsed = Int(Double(max(ms - started, 0)) / Double(rate))
        guard let target = Timeline.step(
            plans, from: Cursor(item: at.item, utterance: index), elapsedMs: elapsed, unit: unit,
            delta: delta)
        else { return }
        go(to: startOf(target))
    }

    func setRate(_ value: Double) {
        rate = Timeline.clampRate(value)
        timePitch.rate = rate
        updateStatus()
        updateNowPlaying()
    }

    func setNowPlaying(_ value: NowPlayingMeta) {
        meta = value
        updateNowPlaying()
    }

    // MARK: Samples

    func playSample(path: String) throws {
        pause(reason: "user")
        guard let file = try? AVAudioFile(forReading: URL(fileURLWithPath: path)) else {
            throw NarrateFailure.missingAudio
        }
        try activateSession()
        sampleNode.stop()
        if file.processingFormat != sampleFormat {
            engine.disconnectNodeOutput(sampleNode)
            engine.connect(sampleNode, to: engine.mainMixerNode, format: file.processingFormat)
            sampleFormat = file.processingFormat
        }
        do {
            if !engine.isRunning { try engine.start() }
        } catch {
            throw NarrateFailure.audioBusy
        }
        sampleNode.scheduleFile(file, at: nil)
        sampleNode.play()
    }

    func stopSample() {
        sampleNode.stop()
    }

    // MARK: Scheduling

    private func buildEngine() {
        engine.attach(node)
        engine.attach(timePitch)
        engine.attach(sampleNode)
        engine.connect(node, to: timePitch, format: AudioSink.format)
        engine.connect(timePitch, to: engine.mainMixerNode, format: AudioSink.format)
        engine.connect(sampleNode, to: engine.mainMixerNode, format: sampleFormat)
        timePitch.rate = rate
        engine.prepare()
    }

    /// Stops the node and forgets what was scheduled; completions from before are ignored.
    private func halt() {
        generation += 1
        node.stop()
        scheduled = []
        scheduledFrames = 0
    }

    private func restart(at position: Position) {
        halt()
        anchor = position
        lastKnown = position
        guard position.item < queue.count else { return }
        schedule(items: position.item..<queue.count, startFrame: position.frame)
        node.play()
    }

    private func schedule(items: Range<Int>, startFrame: AVAudioFramePosition) {
        let current = generation
        for item in items {
            let entry = queue[item]
            for range in Timeline.playedRanges(entry.plan) {
                var start = entry.frame(ms: range.lowerBound)
                let end = entry.frame(ms: range.upperBound)
                if item == items.lowerBound { start = max(start, startFrame) }
                guard end > start else { continue }
                let index = scheduled.count
                scheduled.append(
                    Scheduled(item: item, fileStart: start, count: end - start, playerStart: scheduledFrames))
                scheduledFrames += end - start
                node.scheduleSegment(
                    entry.file, startingFrame: start, frameCount: AVAudioFrameCount(end - start),
                    at: nil, completionCallbackType: .dataPlayedBack
                ) { [weak self] _ in
                    DispatchQueue.main.async { self?.segmentPlayed(index, generation: current) }
                }
            }
        }
    }

    private func segmentPlayed(_ index: Int, generation played: Int) {
        guard played == generation, state == .playing, index == scheduled.count - 1 else { return }
        halt()
        anchor = Position(item: queue.count, frame: 0)
        lastKnown = anchor
        engine.pause()
        stopTicker()
        setState(.ended, reason: "queueEnd")
        updateNowPlaying()
    }

    /// The first moment at or after `position` that plays, or the end of the queue.
    private func normalised(_ position: Position) -> Position {
        var item = position.item
        var ms = item < queue.count ? queue[item].ms(frame: position.frame) : 0
        while item < queue.count {
            let entry = queue[item]
            if let at = Timeline.firstPlayed(entry.plan, fromMs: ms) {
                let frame = at == ms && item == position.item ? position.frame : entry.frame(ms: at)
                return Position(item: item, frame: frame)
            }
            item += 1
            ms = 0
        }
        return Position(item: queue.count, frame: 0)
    }

    private func startOf(_ cursor: Cursor) -> Position {
        let entry = queue[cursor.item]
        return Position(item: cursor.item, frame: entry.frame(ms: entry.utterances[cursor.utterance].startMs))
    }

    private func go(to target: Position) {
        if state == .playing {
            restart(at: target)
        } else {
            anchor = target
            if state == .ended { setState(.paused, reason: "user") }
        }
        lastKnown = target
        // Always report the sentence after a move, even when it's the one already playing, so
        // the app hears that a step back restarted it.
        reported = reported.map { ($0.item, nil, nil) }
        report(target)
        updateNowPlaying()
    }

    /// Where playback is. Once the engine has stopped (iOS stops it before it posts an
    /// interruption), the node has no render time, so it's the last place the ticker saw.
    private func position() -> Position {
        let fallback = state == .playing ? lastKnown : anchor
        guard state == .playing, engine.isRunning, let renderTime = node.lastRenderTime,
            let playerTime = node.playerTime(forNodeTime: renderTime), playerTime.sampleTime >= 0
        else { return fallback }
        let frame = playerTime.sampleTime
        guard let segment = scheduled.last(where: { $0.playerStart <= frame }) else { return fallback }
        let local = frame - segment.playerStart
        if local < segment.count {
            return Position(item: segment.item, frame: segment.fileStart + local)
        }
        return Position(item: segment.item, frame: segment.fileStart + segment.count)
    }

    // MARK: Reporting

    private func startTicker() {
        stopTicker()
        let timer = Timer(timeInterval: inBackground ? 0.25 : 0.04, repeats: true) { [weak self] _ in
            self?.tick()
        }
        RunLoop.main.add(timer, forMode: .common)
        ticker = timer
    }

    private func stopTicker() {
        ticker?.invalidate()
        ticker = nil
    }

    private func tick() {
        let at = position()
        lastKnown = at
        report(at)
        let now = CACurrentMediaTime()
        if !inBackground, now - lastProgressAt >= 0.25, at.item < queue.count {
            lastProgressAt = now
            let entry = queue[at.item]
            emit("progress", ["key": entry.key, "positionMs": entry.ms(frame: at.frame), "durationMs": entry.durationMs])
        }
    }

    private func report(_ at: Position) {
        defer { updateStatus() }
        guard at.item < queue.count else { return }
        let entry = queue[at.item]
        let ms = entry.ms(frame: at.frame)
        let utterance = Timeline.utteranceIndex(entry.utterances, atMs: ms)
        let word = utterance.flatMap { Timeline.wordIndex(entry.utterances[$0], atMs: ms) }
        let previous = reported
        reported = (at.item, utterance, word)

        if previous?.item != at.item {
            emit("itemChange", ["key": entry.key, "sectionId": entry.sectionId])
            updateNowPlaying()
        }
        guard let utterance else { return }
        let id = entry.utterances[utterance].id
        if previous?.item != at.item || previous?.utterance != utterance {
            emit("utterance", ["key": entry.key, "sectionId": entry.sectionId, "utteranceId": id])
        }
        if !inBackground, let word, previous?.item != at.item || previous?.utterance != utterance || previous?.word != word {
            emit("word", ["key": entry.key, "utteranceId": id, "wordIndex": word])
        }
    }

    private func setState(_ next: State, reason: String) {
        state = next
        emit("state", ["state": next.rawValue, "reason": reason])
        updateStatus()
    }

    private func updateStatus() {
        var snapshot: [String: Any] = ["state": state.rawValue, "rate": Double(rate)]
        let at = state == .playing ? lastKnown : anchor
        if at.item < queue.count {
            let entry = queue[at.item]
            let ms = entry.ms(frame: at.frame)
            snapshot["key"] = entry.key
            snapshot["positionMs"] = ms
            snapshot["durationMs"] = entry.durationMs
            if let index = Timeline.utteranceIndex(entry.utterances, atMs: ms) {
                snapshot["utteranceId"] = entry.utterances[index].id
            }
        }
        statusBox.value = snapshot
    }

    private func updateNowPlaying() {
        guard !queue.isEmpty else { return }
        let at = state == .playing ? lastKnown : anchor
        let item = min(at.item, queue.count - 1)
        let entry = queue[item]
        let ms = at.item < queue.count ? entry.ms(frame: at.frame) : entry.durationMs
        let sections = queue.map(\.sectionId)
        let first = queue[Timeline.sectionRun(sections, item: item).lowerBound]
        let clock = Timeline.sectionClock(
            queue.map(\.plan), sections: sections, item: item, ms: ms,
            offsetMs: first.sectionOffsetMs, sectionMs: first.sectionMs)
        nowPlaying.update(
            meta: meta, section: entry.title, elapsedMs: clock.elapsedMs,
            durationMs: clock.durationMs, rate: rate, playing: state == .playing)
    }

    // MARK: Remote commands

    private func remote(_ action: RemoteAction) -> Bool {
        guard !queue.isEmpty else { return false }
        var value: Double?
        var command = ""
        var atEnd = false
        do {
            switch action {
            case .play:
                command = "play"
                try play(reason: "remote")
            case .pause:
                command = "pause"
                // Waiting at the end for the next part: the app hears not to play it.
                if state == .ended { setState(.paused, reason: "remote") } else { pause(reason: "remote") }
            case .toggle:
                command = "toggle"
                if state == .playing { pause(reason: "remote") } else { try play(reason: "remote") }
            case .nextSentence:
                command = "nextSentence"
                try step(unit: .sentence, delta: 1)
            case .previousSentence:
                command = "previousSentence"
                try step(unit: .sentence, delta: -1)
            case .seek(let seconds):
                command = "seek"
                value = seconds
                let item = min(position().item, queue.count - 1)
                let sections = queue.map(\.sectionId)
                let first = queue[Timeline.sectionRun(sections, item: item).lowerBound]
                let target = Timeline.sectionPosition(
                    queue.map(\.plan), sections: sections, item: item,
                    elapsedMs: Int(seconds * 1000), offsetMs: first.sectionOffsetMs)
                let entry = queue[target.item]
                go(to: normalised(Position(item: target.item, frame: entry.frame(ms: target.ms))))
            case .rate(let next):
                command = "rate"
                value = Double(next)
                setRate(Double(next))
            }
        } catch let failure as NarrateFailure where failure == .nothingLoaded {
            atEnd = true
        } catch {
            emit("error", ["message": (error as? NarrateFailure)?.message ?? NarrateFailure.playbackFailed.message])
            return false
        }
        var body: [String: Any] = ["command": command]
        if let value { body["value"] = value }
        if atEnd { body["atEnd"] = true }
        emit("remote", body)
        return true
    }

    // MARK: Audio session

    private func activateSession() throws {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .spokenAudio, policy: .longFormAudio)
            try session.setActive(true)
        } catch {
            throw NarrateFailure.audioBusy
        }
    }

    private func observeSession() {
        let center = NotificationCenter.default
        let session = AVAudioSession.sharedInstance()
        observers = [
            center.addObserver(
                forName: AVAudioSession.interruptionNotification, object: session, queue: .main
            ) { [weak self] note in self?.interrupted(note) },
            center.addObserver(
                forName: AVAudioSession.routeChangeNotification, object: session, queue: .main
            ) { [weak self] note in self?.routeChanged(note) },
            center.addObserver(
                forName: AVAudioSession.mediaServicesWereResetNotification, object: session,
                queue: .main
            ) { [weak self] _ in self?.rebuild() },
            center.addObserver(
                forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
            ) { [weak self] _ in self?.setBackground(true) },
            center.addObserver(
                forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main
            ) { [weak self] _ in self?.setBackground(false) },
            center.addObserver(
                forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main
            ) { [weak self] note in
                guard let self, note.object as? AVAudioEngine === self.engine else { return }
                self.configurationChanged()
            },
        ]
    }

    private func setBackground(_ value: Bool) {
        guard inBackground != value else { return }
        inBackground = value
        if state == .playing { startTicker() }
        if !value {
            // Words weren't reported while away; send the current one again.
            reported = reported.map { ($0.item, $0.utterance, nil) }
            report(state == .playing ? position() : anchor)
        }
    }

    private func interrupted(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
            let type = AVAudioSession.InterruptionType(rawValue: raw)
        else { return }
        switch type {
        case .began:
            resumeAfterInterruption = state == .playing
            pause(reason: "interruption")
            emit("interruption", ["phase": "began", "willResume": resumeAfterInterruption])
        case .ended:
            let options = (note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt)
                .map(AVAudioSession.InterruptionOptions.init) ?? []
            let resume = resumeAfterInterruption && options.contains(.shouldResume)
            resumeAfterInterruption = false
            emit("interruption", ["phase": "ended", "willResume": resume])
            if resume {
                do {
                    try play(reason: "interruption")
                } catch let failure as NarrateFailure where failure == .nothingLoaded {
                    // Interrupted at the end of the queue; there's nothing to resume.
                } catch {
                    emit("error", ["message": NarrateFailure.audioBusy.message])
                }
            }
        @unknown default:
            break
        }
    }

    private func routeChanged(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
            let reason = AVAudioSession.RouteChangeReason(rawValue: raw)
        else { return }
        let name: String
        switch reason {
        case .newDeviceAvailable: name = "newDevice"
        case .oldDeviceUnavailable: name = "oldDeviceUnavailable"
        default: name = "other"
        }
        if reason == .oldDeviceUnavailable {
            pause(reason: "routeChange")
        }
        let output = AVAudioSession.sharedInstance().currentRoute.outputs.first?.portName ?? ""
        emit("route", ["reason": name, "output": output])
    }

    /// The engine stops itself when the output's format changes; pick up where it was.
    private func configurationChanged() {
        guard state == .playing else { return }
        let at = lastKnown
        do {
            try engine.start()
            restart(at: at)
        } catch {
            pause(reason: "error")
            emit("error", ["message": NarrateFailure.playbackFailed.message])
        }
    }

    private func rebuild() {
        let wasPlaying = state == .playing
        let at = state == .playing ? lastKnown : anchor
        generation += 1
        stopTicker()
        engine = AVAudioEngine()
        node = AVAudioPlayerNode()
        timePitch = AVAudioUnitTimePitch()
        sampleNode = AVAudioPlayerNode()
        sampleFormat = AudioSink.format
        buildEngine()
        scheduled = []
        scheduledFrames = 0
        anchor = at
        guard !queue.isEmpty else { return }
        nowPlaying.disable()
        nowPlaying.enable()
        state = .paused
        if wasPlaying {
            do {
                try play(reason: "interruption")
            } catch {
                setState(.paused, reason: "error")
                emit("error", ["message": NarrateFailure.playbackFailed.message])
            }
        } else {
            setState(.paused, reason: "interruption")
        }
    }
}
