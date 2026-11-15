#!/bin/sh
# Exports a release bundle and fails if development-only screens, demo sign-in or fixtures are in it.
set -e
cd "$(dirname "$0")"
OUT=$(mktemp -d "${TMPDIR:-/tmp}/readaloud-release-XXXXXX")
trap 'rm -rf "$OUT"' EXIT
npx expo export --platform ios --output-dir "$OUT" > "$OUT.log" 2>&1 || {
    cat "$OUT.log" >&2
    exit 1
}
BUNDLE=$(find "$OUT" -name "*.hbc" | head -n 1)
FOUND=0
for text in "Developer tools" "Simulate offline" "Reset to fixtures" "Merge checks" \
    "Narration check" "Demo accounts" "Development build" "the code is" "researcher@" \
    "Amara Okafor" "Attention Is All You Need"; do
    if strings "$BUNDLE" | grep -q "$text"; then
        echo "The release bundle contains \"$text\"." >&2
        FOUND=1
    fi
done
rm -f "$OUT.log"
if [ "$FOUND" -ne 0 ]; then exit 1; fi
echo "The release bundle has no development screens or fixtures."
