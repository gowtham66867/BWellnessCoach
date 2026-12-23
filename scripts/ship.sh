#!/usr/bin/env bash
# One command to finish: record the Sarvam voice, test, deploy, and push to GitHub.
#   bash scripts/ship.sh
set -uo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

step "1/4 Record the Sarvam voice (paste your Sarvam key when asked; it is not saved)"
if npm run -s voice -- 1; then
  npm run -s voice || echo "Voice stopped early. Finished lines are kept; carrying on."
else
  echo "Voice test failed. Carrying on without it; the phone's own voice will be used."
fi

step "2/4 Run tests and evaluations"
if ! npm test >/tmp/bw-test.log 2>&1; then
  grep -E "^not ok|^# (pass|fail)" /tmp/bw-test.log
  echo "Tests failed, so nothing was deployed. Send /tmp/bw-test.log to Claude."
  exit 1
fi
grep -E "^# (pass|fail)" /tmp/bw-test.log
npm run -s eval | grep -E "Passed|Agent eval"

step "3/4 Deploy to https://b-wellness-prototype.web.app"
( cd ../BWellnessCoach-static-preview && \
  { npx -y firebase-tools projects:list >/dev/null 2>&1 || npx -y firebase-tools login; } && \
  npx -y firebase-tools deploy --only hosting --project b-wellness-prototype ) || echo "Deploy failed. Run this step again."

step "4/4 Push to GitHub"
REPO="https://github.com/gowtham66867/BWellnessCoach.git"
[ -d .git ] || git init -q -b main
git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REPO"
git add -A
git -c user.name="Gowtham Ramachandra" -c user.email="gowtham66867@users.noreply.github.com" commit -q -m "B Wellness Coach: offline-first wellness agent" || true
git push -u origin main || echo "Push failed. Create the empty public repo $REPO first, then run: git push -u origin main"

printf '\nDone. Live: https://b-wellness-prototype.web.app  Code: %s\n' "$REPO"
