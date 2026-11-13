import ExpoModulesCore

final class NotBuiltException: Exception, @unchecked Sendable {
    override var reason: String {
        "Narration isn't built yet."
    }
}
