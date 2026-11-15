#!/bin/sh
# Renders the app icons and splash images in apps/app/assets from the SVGs here.
set -e
cd "$(dirname "$0")"
OUT=../apps/app/assets
png() { rsvg-convert -w "$3" -h "$3" "$1" | magick - $4 -depth 8 "$OUT/$2"; }
png icon.svg icon.png 1024 "-alpha off"
png icon-dark.svg icon-dark.png 1024 "-alpha off"
png icon-tinted.svg icon-tinted.png 1024 "-alpha off -colorspace Gray"
png adaptive-foreground.svg adaptive-foreground.png 1024 ""
png adaptive-monochrome.svg adaptive-monochrome.png 1024 ""
png splash-light.svg splash.png 600 ""
png splash-dark.svg splash-dark.png 600 ""
