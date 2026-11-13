import Foundation

enum TimingsTests {
    static func run() {
        expect(Timings.ms(frames: 22050, sampleRate: 22050), 1000, "a second of frames")
        expect(Timings.frames(ms: 250, sampleRate: 22050), 5513, "a pause in frames")

        expect(Timings.markerFrames([0, 19456, 48128], bytesPerFrame: 4), [0, 4864, 12032],
               "byte offsets become frames")
        expect(Timings.markerFrames([0, 3], bytesPerFrame: 0), [0, 3], "no frame size")
        expect(Timings.markerFrames([], bytesPerFrame: 4), [], "no markers")

        let text = "Each query attends."
        let marks = [
            WordMark(offset: 11025, location: 5, length: 5),
            WordMark(offset: 0, location: 0, length: 4),
            WordMark(offset: 22050, location: 11, length: 7),
        ]
        let timing = Timings.utterance(
            id: "S1.B1.1", textLength: text.utf16.count, startFrame: 22050, frameCount: 33075,
            marks: marks, bytesPerFrame: 1, sourceRate: 22050,
            outputRate: 22050)
        expect(timing.startMs, 1000, "utterance starts after what came before")
        expect(timing.endMs, 2500, "utterance ends with its speech")
        expect(timing.words.map(\.start), [0, 5, 11], "words sorted by time")
        expect(timing.words.map(\.startMs), [1000, 1500, 2000], "word starts")
        expect(timing.words.map(\.endMs), [1500, 2000, 2500], "word ends at the next word")

        let resampled = Timings.utterance(
            id: "a", textLength: 10, startFrame: 0, frameCount: 22050,
            marks: [WordMark(offset: 96000, location: 0, length: 3)],
            bytesPerFrame: 4, sourceRate: 48000, outputRate: 22050)
        expect(resampled.words.first?.startMs, 500, "offsets scale from the voice's rate")

        let messy = Timings.utterance(
            id: "b", textLength: 6, startFrame: 0, frameCount: 100,
            marks: [
                WordMark(offset: 0, location: 0, length: 3),
                WordMark(offset: 0, location: 0, length: 3),
                WordMark(offset: 50, location: 4, length: 0),
                WordMark(offset: 60, location: 9, length: 2),
                WordMark(offset: 500, location: 4, length: 9),
            ], bytesPerFrame: 1, sourceRate: 22050, outputRate: 22050)
        expect(messy.words.map(\.start), [0, 4], "duplicates, empty and outside words dropped")
        expect(messy.words.last?.length, 2, "a word is cut at the end of the text")
        expect(messy.words.last?.startMs, messy.endMs, "a late marker is held to the end")

        let silent = Timings.utterance(
            id: "c", textLength: 0, startFrame: 44100, frameCount: 0, marks: [],
            bytesPerFrame: 2, sourceRate: 22050, outputRate: 22050)
        expect(silent.startMs, silent.endMs, "an empty utterance takes no time")
        expect(silent.words, [], "an empty utterance has no words")
    }
}
