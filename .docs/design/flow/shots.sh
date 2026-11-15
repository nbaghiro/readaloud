#!/bin/sh
# Captures every screen into .docs/design/shots, in light then dark, on "Readaloud iPhone 17 Pro"
# against Metro on 8153 and the local API on 8150. Pass flow names to capture only those, for example
# `sh shots.sh reader`. `pnpm seed` puts the test accounts back before each flow and once more at
# the end, and the simulator's theme and status bar go back to normal.
set -e
cd "$(dirname "$0")"
DEVICE=$(xcrun simctl list devices available | sed -n 's/^ *Readaloud iPhone 17 Pro (\([0-9A-F-]*\)).*/\1/p' | head -n 1)
if [ -z "$DEVICE" ]; then
    echo "The simulator \"Readaloud iPhone 17 Pro\" doesn't exist." >&2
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
FLOWS=${*:-sign-in onboarding empty reader papers settings add plans systems maths dev}
OUT=$(mktemp -d)
FAILED=""
xcrun simctl status_bar "$DEVICE" override --time 9:41 --dataNetwork wifi --wifiMode active \
    --wifiBars 3 --cellularMode active --cellularBars 4 --operatorName "" \
    --batteryState discharging --batteryLevel 100
for THEME in light dark; do
    xcrun simctl ui "$DEVICE" appearance "$THEME"
    for FLOW in $FLOWS; do
        pnpm --silent --filter api seed > /dev/null
        maestro --device "$DEVICE" test --test-output-dir "$OUT/$THEME-$FLOW" -e THEME="$THEME" \
            "$FLOW.yaml" || FAILED="$FAILED $THEME/$FLOW"
    done
done
mkdir -p ../shots
find "$OUT" -path '*/takeScreenshot/*.png' -exec cp {} ../shots/ \;
pnpm --silent --filter api seed > /dev/null
xcrun simctl ui "$DEVICE" appearance light
xcrun simctl status_bar "$DEVICE" clear
rm -rf "$OUT"
if [ -n "$FAILED" ]; then
    echo "These flows failed:$FAILED" >&2
    exit 1
fi
