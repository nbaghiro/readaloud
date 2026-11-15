#!/bin/sh
# Runs the Maestro flows on "Readaloud iPhone 17 Pro" against Metro on 8153 and the local API on
# 8150. Before each flow `pnpm seed` puts the test accounts back as they're defined, so the flows
# run in any order. Pass a folder or a flow file to run only those, for example
# `pnpm flows flows/amara`.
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
if ! curl -s http://localhost:8150/health/deep | grep -q '"ok":true'; then
    echo "The API isn't running on 8150. Start it with pnpm api." >&2
    exit 1
fi
TARGET=${1:-flows}
if [ -d "$TARGET" ]; then
    FILES=$(find "$TARGET" -mindepth 1 -name '*.yaml' ! -name '_*' ! -name 'config.yaml' | sort)
else
    FILES=$TARGET
fi
OUT=../../.scratchpad/qa/flows
mkdir -p "$OUT"
PASSED=0
FAILED=""
for FLOW in $FILES; do
    pnpm --silent --filter api seed > /dev/null
    NAME=$(echo "$FLOW" | sed 's#^flows/##; s#\.yaml$##; s#/#-#g')
    if maestro --device "$DEVICE" test --test-output-dir "$OUT/$NAME" "$FLOW"; then
        PASSED=$((PASSED + 1))
    else
        FAILED="$FAILED $FLOW"
    fi
done
pnpm --silent --filter api seed > /dev/null
echo "$PASSED passed."
if [ -n "$FAILED" ]; then
    echo "These flows failed:$FAILED" >&2
    exit 1
fi
