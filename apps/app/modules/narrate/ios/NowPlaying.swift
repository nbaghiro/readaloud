import MediaPlayer
import UIKit

struct NowPlayingMeta: Equatable {
    var title: String
    var artist: String
    var artworkFile: String?
}

enum RemoteAction {
    case play
    case pause
    case toggle
    case nextSentence
    case previousSentence
    case seek(seconds: Double)
    case rate(Float)
}

/// The lock screen, Control Center and headphone controls. Next and previous track move by a
/// sentence, which is also what a headphone double and triple press send.
final class NowPlaying {
    static let rates: [Float] = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]

    var handler: ((RemoteAction) -> Bool)?

    private var targets: [(MPRemoteCommand, Any)] = []
    private var artworkFile: String?
    private var artwork: MPMediaItemArtwork?

    func enable() {
        guard targets.isEmpty else { return }
        let center = MPRemoteCommandCenter.shared()
        add(center.playCommand) { _ in .play }
        add(center.pauseCommand) { _ in .pause }
        add(center.togglePlayPauseCommand) { _ in .toggle }
        add(center.nextTrackCommand) { _ in .nextSentence }
        add(center.previousTrackCommand) { _ in .previousSentence }
        add(center.changePlaybackPositionCommand) { event in
            (event as? MPChangePlaybackPositionCommandEvent).map { .seek(seconds: $0.positionTime) }
        }
        center.changePlaybackRateCommand.supportedPlaybackRates = Self.rates.map { NSNumber(value: $0) }
        add(center.changePlaybackRateCommand) { event in
            (event as? MPChangePlaybackRateCommandEvent).map { .rate($0.playbackRate) }
        }
        for command in [center.skipForwardCommand, center.skipBackwardCommand, center.seekForwardCommand, center.seekBackwardCommand] {
            command.isEnabled = false
        }
    }

    func disable() {
        for (command, target) in targets {
            command.removeTarget(target)
            command.isEnabled = false
        }
        targets = []
    }

    func update(
        meta: NowPlayingMeta, section: String, elapsedMs: Int, durationMs: Int, rate: Float,
        playing: Bool
    ) {
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: meta.title,
            MPMediaItemPropertyArtist: meta.artist,
            MPMediaItemPropertyAlbumTitle: section,
            MPMediaItemPropertyPlaybackDuration: Double(durationMs) / 1000,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: Double(elapsedMs) / 1000,
            MPNowPlayingInfoPropertyPlaybackRate: playing ? Double(rate) : 0,
            MPNowPlayingInfoPropertyDefaultPlaybackRate: 1.0,
            MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
        ]
        if let artwork = artwork(for: meta.artworkFile) {
            info[MPMediaItemPropertyArtwork] = artwork
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    func clear() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    }

    private func add(_ command: MPRemoteCommand, _ action: @escaping (MPRemoteCommandEvent) -> RemoteAction?) {
        command.isEnabled = true
        let target = command.addTarget { [weak self] event in
            guard let action = action(event), let handler = self?.handler else {
                return .commandFailed
            }
            return handler(action) ? .success : .noActionableNowPlayingItem
        }
        targets.append((command, target))
    }

    private func artwork(for file: String?) -> MPMediaItemArtwork? {
        if file == artworkFile { return artwork }
        artworkFile = file
        artwork = file.flatMap { UIImage(contentsOfFile: $0) }.map { image in
            MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        }
        return artwork
    }
}
