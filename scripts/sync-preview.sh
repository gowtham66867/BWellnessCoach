#!/usr/bin/env bash
# Copy the app into ../BWellnessCoach-static-preview so both builds match.
# Only the page mode differs. Hosting files come from deploy/.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="../BWellnessCoach-static-preview"
mkdir -p "$OUT/src/core"
cp -R public/. "$OUT/"
cp src/core/*.mjs "$OUT/src/core/"
cp deploy/* deploy/.firebaserc "$OUT/"
sed 's/name="b-coach-mode" content="local-server"/name="b-coach-mode" content="static-preview"/' public/index.html > "$OUT/index.html"
echo "Static preview updated."
