import ExpoModulesCore
import Foundation

/// An error whose message may be shown as is. `code` lets JavaScript tell them apart.
struct NarrateFailure: LocalizedError, Equatable {
    let code: String
    let message: String

    var errorDescription: String? { message }

    static let cancelled = NarrateFailure(
        code: "ERR_NARRATE_CANCELLED", message: "The narration was stopped before it finished.")
    static let noVoice = NarrateFailure(
        code: "ERR_NARRATE_VOICE",
        message: "This voice isn't on your iPhone. You can download voices in Settings, Accessibility, Spoken Content."
    )
    static let lowSpace = NarrateFailure(
        code: "ERR_NARRATE_SPACE",
        message: "Your iPhone is nearly out of space, so this section can't be prepared. Free some up and try again."
    )
    static let renderFailed = NarrateFailure(
        code: "ERR_NARRATE_RENDER",
        message: "This section couldn't be prepared for listening. Please try again.")
    static let voiceStalled = NarrateFailure(
        code: "ERR_NARRATE_RENDER",
        message: "The voice stopped partway through this section. Please try again, or choose another voice."
    )
    static let missingAudio = NarrateFailure(
        code: "ERR_NARRATE_MISSING",
        message: "The audio for this section is missing. It needs to be prepared again.")
    static let nothingLoaded = NarrateFailure(
        code: "ERR_NARRATE_EMPTY", message: "There's nothing ready to play yet.")
    static let notInQueue = NarrateFailure(
        code: "ERR_NARRATE_NOT_QUEUED", message: "That part of the paper isn't ready to play yet.")
    static let audioBusy = NarrateFailure(
        code: "ERR_NARRATE_AUDIO",
        message: "Audio can't play right now, perhaps because of a call. Try again in a moment.")
    static let playbackFailed = NarrateFailure(
        code: "ERR_NARRATE_AUDIO", message: "Playback stopped unexpectedly. Please try again.")

    static func invalid(_ message: String) -> NarrateFailure {
        NarrateFailure(code: "ERR_NARRATE_INVALID", message: message)
    }

    var exception: Exception {
        Exception(name: "NarrateError", description: message, code: code)
    }

    static func exception(_ error: Error) -> Exception {
        ((error as? NarrateFailure) ?? renderFailed).exception
    }
}
