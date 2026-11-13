# Local native modules

Swift, iOS only, written with the Expo Modules API. Each folder's TypeScript entry declares the
module's contract, and `.docs/plan-v1.md` explains how it works. Android comes later behind the
same TypeScript contracts.

- `narrate`: renders a section with `AVSpeechSynthesizer` into cached audio with sentence and word
  timings, and plays a queue of sections at 0.5x to 4x with Now Playing, remote commands,
  interruptions and route changes.
