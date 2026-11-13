# Working on readaloud

readaloud (a working name) is an iPhone app that reads technical papers aloud with the text in
sync. Published by GalleoApp, Inc.

Read `.docs/architecture.md` and `.docs/plan-v1.md` before changing anything. They hold the folder
map, the rules, the contracts between core, the fake backend, the native module and the screens,
who owns which file, the versions, the ports and the brand. `.docs/decisions.md` records what's
been decided and when; `.docs/design-system.md` and `.scratchpad/index.html` are the design.

- The design is final: Journal, exactly as drawn in `.scratchpad/index.html`. Match its screens,
  copy and behaviour; where the plan changes copy for honesty, the plan says so.
- The backend is interfaces only: services in `packages/core`, fakes in `apps/app/src`, chosen in
  `src/backend.ts`. Nothing in user-facing copy pretends a server exists.
- Simplicity first: one file per concept, no `utils`, `helpers`, `types` or `components` folders,
  no barrel files, routes only pick a screen from `src/`.
- `packages/core` is plain TypeScript and imports nothing from the repo. `packages/arxiv` imports
  only core. Apps never import each other.
- Tests sit beside the code they test. Run `pnpm check` before every commit and keep it green.
- Style: 4 spaces, double quotes, semicolons, width 100, no `any`, no `console` in app code, no
  `void` on floating promises, comments only for a non-obvious reason, no phase numbers in code.
- Local ports are 8150 to 8159 only; Metro is 8153. The simulator is "Readaloud iPhone 17 Pro".
  Never touch Oncesaid's simulator, ports, repo or DerivedData.
- Demo fixtures are for development builds only and never ship in a release bundle.
- User-facing copy is plain, warm and precise, with no em dashes. Follow `~/.claude/writing-voice.md`.
- Commits are single-line plain sentences with no co-author or attribution trailer. Never push.
- Decisions that change the plan get a dated entry in `.docs/decisions.md`.
