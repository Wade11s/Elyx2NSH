#!/usr/bin/env bash
# Capture the running NSH app for docs/ — and the matching Elyx renders.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .design-cache

# 1. Elyx: the design side, at 2x, without the canvas's layer labels.
(cd design && elyx render screens/Home.elyx --no-annotations --scale 2 -o ../.design-cache/elyx-light.png)
(cd design && elyx render screens/Home.elyx --no-annotations --scale 2 --context appearance=dark -o ../.design-cache/elyx-dark.png)

# 2. NSH: the implementation side, flipped on for one run.
sed -i.bak 's/^const CAPTURE = false;/const CAPTURE = true;/' app/tools/capture.test.tsx
# Restore the file even when the capture run fails.
trap 'mv -f app/tools/capture.test.tsx.bak app/tools/capture.test.tsx 2>/dev/null || true' EXIT
(cd app && nsh test tools/capture.test.tsx --target macos)

echo "captured:"
ls -la .design-cache/*.png
