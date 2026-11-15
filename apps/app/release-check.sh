#!/bin/sh
# Exports a release bundle and fails if development-only screens, the local API address or the
# simulator's sample scan pages are in it.
set -e
cd "$(dirname "$0")"
OUT=$(mktemp -d "${TMPDIR:-/tmp}/readaloud-release-XXXXXX")
trap 'rm -rf "$OUT"' EXIT
EXPO_PUBLIC_API_URL= npx expo export --platform ios --output-dir "$OUT" > "$OUT.log" 2>&1 || {
    cat "$OUT.log" >&2
    exit 1
}
BUNDLE=$(find "$OUT" -name "*.hbc" | head -n 1)
FOUND=0
for text in "Developer tools" "Simulate offline" "Slow network" "Clear narration cache" \
    "Merge checks" "Narration check" "localhost:8150"; do
    if strings "$BUNDLE" | grep -q "$text"; then
        echo "The release bundle contains \"$text\"." >&2
        FOUND=1
    fi
done
# Exported assets are named by their MD5.
for page in assets/dev/*; do
    if [ -n "$(find "$OUT" -name "$(md5 -q "$page")*")" ]; then
        echo "The release bundle contains $page." >&2
        FOUND=1
    fi
done
rm -f "$OUT.log"
if [ "$FOUND" -ne 0 ]; then exit 1; fi
echo "The release bundle has no development screens, local addresses or sample pages."
