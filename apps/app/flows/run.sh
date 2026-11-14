#!/bin/sh
# Runs the Maestro flows on "Readaloud iPhone 17 Pro" against Metro on 8153.
# Pass a folder or a flow file to run only those, for example `pnpm flows flows/researcher`.
set -e
cd "$(dirname "$0")/.."
DEVICE=$(xcrun simctl list devices available | sed -n 's/^ *Readaloud iPhone 17 Pro (\([0-9A-F-]*\)).*/\1/p' | head -n 1)
if [ -z "$DEVICE" ]; then
    echo "The simulator \"Readaloud iPhone 17 Pro\" doesn't exist. Create it with xcrun simctl create." >&2
    exit 1
fi
if ! curl -s http://localhost:8153/status | grep -q running; then
    echo "Metro isn't running on 8153. Start it with pnpm --filter app start." >&2
    exit 1
fi
OUT=../../.scratchpad/qa/flows
mkdir -p "$OUT"
exec maestro --device "$DEVICE" test --test-output-dir "$OUT" "${1:-flows}"
