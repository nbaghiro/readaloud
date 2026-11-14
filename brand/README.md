# Brand

The open journal, as chosen on the logo page (`.docs/decisions.md`, 14 November 2026). Run
`sh brand/render.sh` after changing any SVG here; it writes the PNGs in `apps/app/assets` that
`apps/app/app.config.ts` uses. It needs `rsvg-convert` and ImageMagick.

- `icon.svg`, `icon-dark.svg`, `icon-tinted.svg`: the iOS icon in its default, dark and tinted
  appearances, rendered at 1024 px with no transparency.
- `adaptive-foreground.svg`, `adaptive-monochrome.svg`: the Android adaptive icon layers, drawn
  inside the safe zone. The background is ink blue `#1f3d6b`, set in the config.
- `splash-light.svg`, `splash-dark.svg`: the native splash image, the mark with its pages a few
  degrees short of flat and no lines. `apps/app/src/splash.tsx` starts from this frame, so its
  geometry has to match.
