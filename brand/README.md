# Brand

- `icon.svg`: the app icon, three lines of text with the middle one drawn as a sound wave, white
  on ink blue `#1f3d6b`. `apps/app/assets/icon.png` is rendered from it at 1024 px with
  `rsvg-convert -w 1024 -h 1024 brand/icon.svg | magick - -alpha off -depth 8 apps/app/assets/icon.png`.

The light, dark and tinted variants and the store screenshots are drawn in `.scratchpad/index.html`
and described in `.docs/design-system.md`.
