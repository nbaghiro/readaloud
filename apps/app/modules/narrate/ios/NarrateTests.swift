import Foundation

/// Runs the module's pure Swift tests on the Mac: `sh modules/narrate/ios/test.sh`. Not part of the
/// app; the podspec leaves out every `*Tests.swift` file.
@main
struct NarrateTests {
    static var failures = 0
    static var count = 0

    static func main() {
        TimingsTests.run()
        TimelineTests.run()
        print("\(count - failures) of \(count) passed")
        exit(failures == 0 ? 0 : 1)
    }
}

func expect<T: Equatable>(
    _ actual: T, _ expected: T, _ name: String, file: StaticString = #file, line: UInt = #line
) {
    NarrateTests.count += 1
    if actual != expected {
        NarrateTests.failures += 1
        print("FAIL \(name) (line \(line)): expected \(expected), got \(actual)")
    }
}
