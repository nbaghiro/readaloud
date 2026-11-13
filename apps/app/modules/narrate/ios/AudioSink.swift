import AVFoundation

/// Writes a section's audio to one AAC file at 22.05 kHz mono, converting whatever the voice
/// produces and counting frames so timings can be placed.
final class AudioSink {
    static let sampleRate = 22050.0
    static let format = AVAudioFormat(
        commonFormat: .pcmFormatFloat32, sampleRate: sampleRate, channels: 1, interleaved: false)!

    private let file: AVAudioFile
    private var converter: AVAudioConverter?
    private(set) var framesWritten: Int64 = 0

    init(url: URL) throws {
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: Self.sampleRate,
            AVNumberOfChannelsKey: 1,
            AVEncoderBitRateKey: 48_000,
        ]
        file = try AVAudioFile(
            forWriting: url, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false)
    }

    /// Returns the number of output frames written for this buffer.
    @discardableResult
    func write(_ buffer: AVAudioPCMBuffer) throws -> Int64 {
        guard buffer.frameLength > 0 else { return 0 }
        if buffer.format == Self.format {
            try file.write(from: buffer)
            framesWritten += Int64(buffer.frameLength)
            return Int64(buffer.frameLength)
        }
        let converter = try converter(for: buffer.format)
        let ratio = Self.sampleRate / buffer.format.sampleRate
        let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 1024
        guard let output = AVAudioPCMBuffer(pcmFormat: Self.format, frameCapacity: capacity) else {
            throw NarrateFailure.renderFailed
        }
        var given = false
        var conversionError: NSError?
        let status = converter.convert(to: output, error: &conversionError) { _, inputStatus in
            if given {
                inputStatus.pointee = .noDataNow
                return nil
            }
            given = true
            inputStatus.pointee = .haveData
            return buffer
        }
        if status == .error {
            throw conversionError ?? NarrateFailure.renderFailed
        }
        guard output.frameLength > 0 else { return 0 }
        try file.write(from: output)
        framesWritten += Int64(output.frameLength)
        return Int64(output.frameLength)
    }

    func writeSilence(ms: Int) throws {
        var remaining = Timings.frames(ms: ms, sampleRate: Self.sampleRate)
        while remaining > 0 {
            let count = AVAudioFrameCount(min(remaining, 8192))
            guard let silence = AVAudioPCMBuffer(pcmFormat: Self.format, frameCapacity: count) else {
                throw NarrateFailure.renderFailed
            }
            silence.frameLength = count
            if let channel = silence.floatChannelData?[0] {
                channel.update(repeating: 0, count: Int(count))
            }
            try file.write(from: silence)
            framesWritten += Int64(count)
            remaining -= Int64(count)
        }
    }

    func close() {
        file.close()
    }

    private func converter(for format: AVAudioFormat) throws -> AVAudioConverter {
        if let converter, converter.inputFormat == format { return converter }
        guard let made = AVAudioConverter(from: format, to: Self.format) else {
            throw NarrateFailure.renderFailed
        }
        converter = made
        return made
    }
}
