import AVFoundation
import ExpoModulesCore

public class NarrateModule: Module {
    public func definition() -> ModuleDefinition {
        Name("Narrate")

        Events(
            "renderProgress", "state", "utterance", "word", "progress", "itemChange",
            "remote", "interruption", "route", "error"
        )

        AsyncFunction("listVoices") { () -> [[String: Any]] in
            AVSpeechSynthesisVoice.speechVoices()
                .filter { $0.language.hasPrefix("en") }
                .map { voice in
                    [
                        "identifier": voice.identifier,
                        "name": voice.name,
                        "language": voice.language,
                        "quality": Self.quality(voice.quality),
                        "gender": Self.gender(voice.gender),
                    ]
                }
        }

        AsyncFunction("renderSection") { (_: [String: Any]) -> [String: Any] in
            throw NotBuiltException()
        }

        AsyncFunction("cancelRender") { (_: String) in
            throw NotBuiltException()
        }

        AsyncFunction("load") { (_: [String: Any]) in
            throw NotBuiltException()
        }

        AsyncFunction("append") { (_: [[String: Any]]) in
            throw NotBuiltException()
        }

        AsyncFunction("setSkips") { (_: String, _: [String]) in
            throw NotBuiltException()
        }

        AsyncFunction("play") {
            throw NotBuiltException()
        }

        AsyncFunction("pause") {
            throw NotBuiltException()
        }

        AsyncFunction("stop") {
            throw NotBuiltException()
        }

        AsyncFunction("seek") { (_: [String: Any]) in
            throw NotBuiltException()
        }

        AsyncFunction("step") { (_: String, _: Int) in
            throw NotBuiltException()
        }

        AsyncFunction("setRate") { (_: Double) in
            throw NotBuiltException()
        }

        AsyncFunction("setNowPlaying") { (_: [String: Any]) in
            throw NotBuiltException()
        }

        Function("getStatus") { () -> [String: Any] in
            ["state": "idle", "rate": 1.0]
        }

        AsyncFunction("playSample") { (_: String) in
            throw NotBuiltException()
        }

        AsyncFunction("stopSample") {
            throw NotBuiltException()
        }
    }

    private static func quality(_ quality: AVSpeechSynthesisVoiceQuality) -> String {
        switch quality {
        case .premium: return "premium"
        case .enhanced: return "enhanced"
        default: return "default"
        }
    }

    private static func gender(_ gender: AVSpeechSynthesisVoiceGender) -> String {
        switch gender {
        case .male: return "male"
        case .female: return "female"
        default: return "unspecified"
        }
    }
}
