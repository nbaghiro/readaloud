import AVFoundation

/// The English system voices on this phone, best quality first. Novelty voices (Bells, Bad News
/// and the like) are left out, since they can't read a paper.
enum VoiceCatalog {
    static func english() -> [[String: Any]] {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("en") && !$0.voiceTraits.contains(.isNoveltyVoice) }
            .sorted { rank($0.quality) > rank($1.quality) }
            .map { voice in
                [
                    "identifier": voice.identifier,
                    "name": voice.name,
                    "language": voice.language,
                    "quality": quality(voice.quality),
                    "gender": gender(voice.gender),
                ]
            }
    }

    private static func rank(_ quality: AVSpeechSynthesisVoiceQuality) -> Int {
        switch quality {
        case .premium: return 2
        case .enhanced: return 1
        default: return 0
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
