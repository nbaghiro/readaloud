import AVFoundation
import ExpoModulesCore

struct UtteranceRecord: Record {
    @Field var id: String = ""
    @Field var text: String = ""
    @Field var pauseAfterMs: Double = 0
}

struct RenderOptionsRecord: Record {
    @Field var key: String = ""
    @Field var directory: String = ""
    @Field var voice: String = ""
    @Field var utterances: [UtteranceRecord] = []
}

struct WordTimingRecord: Record {
    @Field var startMs: Double = 0
    @Field var endMs: Double = 0
    @Field var start: Double = 0
    @Field var length: Double = 0
}

struct UtteranceTimingRecord: Record {
    @Field var id: String = ""
    @Field var startMs: Double = 0
    @Field var endMs: Double = 0
    @Field var words: [WordTimingRecord] = []
}

struct QueueItemRecord: Record {
    @Field var key: String = ""
    @Field var sectionId: String = ""
    @Field var audioFile: String = ""
    @Field var utterances: [UtteranceTimingRecord] = []
    @Field var skip: [String] = []
    @Field var title: String = ""
    @Field var sectionOffsetMs: Double = 0
    @Field var sectionMs: Double = 0
}

struct NowPlayingRecord: Record {
    @Field var title: String = ""
    @Field var artist: String = ""
    @Field var artworkFile: String?
}

struct StartRecord: Record {
    @Field var key: String = ""
    @Field var utteranceId: String?
}

struct LoadOptionsRecord: Record {
    @Field var queue: [QueueItemRecord] = []
    @Field var start: StartRecord = StartRecord()
    @Field var rate: Double = 1
    @Field var nowPlaying: NowPlayingRecord = NowPlayingRecord()
    @Field var autoplay: Bool = false
}

struct SeekRecord: Record {
    @Field var key: String = ""
    @Field var utteranceId: String = ""
}

public class NarrateModule: Module {
    private let renderer = SectionRenderer()
    private let status = StatusBox()
    private lazy var player: Player = {
        let player = Player(status: status)
        player.emit = { [weak self] name, body in self?.sendEvent(name, body) }
        return player
    }()

    public func definition() -> ModuleDefinition {
        Name("Narrate")

        Events(
            "renderProgress", "state", "utterance", "word", "progress", "itemChange",
            "remote", "interruption", "route", "error"
        )

        AsyncFunction("listVoices") { () -> [[String: Any]] in
            VoiceCatalog.english()
        }

        AsyncFunction("renderSection") { (options: RenderOptionsRecord) async throws -> [String: Any] in
            let request = try Self.renderRequest(options)
            do {
                let result = try await self.renderer.render(request) { [weak self] fraction in
                    self?.sendEvent("renderProgress", ["key": request.key, "fraction": fraction])
                }
                return result.dictionary
            } catch {
                throw NarrateFailure.exception(error)
            }
        }

        AsyncFunction("cancelRender") { (key: String) in
            self.renderer.cancel(key: key)
        }

        AsyncFunction("load") { (options: LoadOptionsRecord) in
            try Self.mapped {
                let entries = try options.queue.map(Self.entry)
                try self.player.load(
                    entries, startKey: options.start.key, startUtterance: options.start.utteranceId,
                    rate: options.rate, meta: Self.meta(options.nowPlaying),
                    autoplay: options.autoplay)
            }
        }.runOnQueue(.main)

        AsyncFunction("append") { (items: [QueueItemRecord]) in
            try Self.mapped { self.player.append(try items.map(Self.entry)) }
        }.runOnQueue(.main)

        AsyncFunction("setSkips") { (key: String, skip: [String]) in
            self.player.setSkips(key: key, skip: skip)
        }.runOnQueue(.main)

        AsyncFunction("play") {
            try Self.mapped { try self.player.play(reason: "user") }
        }.runOnQueue(.main)

        AsyncFunction("pause") {
            self.player.pause(reason: "user")
        }.runOnQueue(.main)

        AsyncFunction("stop") {
            self.player.stop()
        }.runOnQueue(.main)

        AsyncFunction("seek") { (target: SeekRecord) in
            try Self.mapped { try self.player.seek(key: target.key, utteranceId: target.utteranceId) }
        }.runOnQueue(.main)

        AsyncFunction("step") { (unit: String, delta: Int) in
            try Self.mapped {
                guard let unit = StepUnit(rawValue: unit) else {
                    throw NarrateFailure.invalid("A step moves by a sentence or a section.")
                }
                try self.player.step(unit: unit, delta: delta)
            }
        }.runOnQueue(.main)

        AsyncFunction("setRate") { (rate: Double) in
            self.player.setRate(rate)
        }.runOnQueue(.main)

        AsyncFunction("setNowPlaying") { (meta: NowPlayingRecord) in
            self.player.setNowPlaying(Self.meta(meta))
        }.runOnQueue(.main)

        Function("getStatus") { () -> [String: Any] in
            self.status.value
        }

        AsyncFunction("playSample") { (audioFile: String) in
            try Self.mapped { try self.player.playSample(path: Self.path(audioFile)) }
        }.runOnQueue(.main)

        AsyncFunction("stopSample") {
            self.player.stopSample()
        }.runOnQueue(.main)
    }

    private static func renderRequest(_ options: RenderOptionsRecord) throws -> RenderRequest {
        guard !options.key.isEmpty, !options.directory.isEmpty else {
            throw NarrateFailure.invalid("A render needs a key and a folder.").exception
        }
        guard !options.utterances.isEmpty else {
            throw NarrateFailure.invalid("There's nothing in this section to read.").exception
        }
        return RenderRequest(
            key: options.key,
            directory: URL(fileURLWithPath: path(options.directory), isDirectory: true),
            voice: options.voice,
            lines: options.utterances.map {
                RenderRequest.Line(id: $0.id, text: $0.text, pauseAfterMs: Int($0.pauseAfterMs))
            })
    }

    private static func entry(_ item: QueueItemRecord) throws -> QueueEntry {
        let utterances = item.utterances.map { utterance in
            UtteranceTime(
                id: utterance.id, startMs: Int(utterance.startMs), endMs: Int(utterance.endMs),
                words: utterance.words.map {
                    WordTime(
                        startMs: Int($0.startMs), endMs: Int($0.endMs), start: Int($0.start),
                        length: Int($0.length))
                })
        }
        return try QueueEntry(
            key: item.key, sectionId: item.sectionId, title: item.title,
            audioFile: path(item.audioFile), utterances: utterances, skip: item.skip,
            sectionOffsetMs: Int(item.sectionOffsetMs), sectionMs: Int(item.sectionMs))
    }

    private static func meta(_ record: NowPlayingRecord) -> NowPlayingMeta {
        NowPlayingMeta(
            title: record.title, artist: record.artist, artworkFile: record.artworkFile.map(path))
    }

    /// The contract asks for plain paths; a `file://` URI is accepted too rather than failing.
    private static func path(_ value: String) -> String {
        guard value.hasPrefix("file://"), let url = URL(string: value) else { return value }
        return url.path
    }

    private static func mapped(_ body: () throws -> Void) throws {
        do {
            try body()
        } catch {
            throw NarrateFailure.exception(error)
        }
    }
}
