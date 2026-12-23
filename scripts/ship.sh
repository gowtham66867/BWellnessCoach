#!/usr/bin/env bash
# Finish the submission. Run all steps, or one:
#   bash scripts/ship.sh            voice, test, deploy, push
#   bash scripts/ship.sh voice | fola | test | deploy | push
set -uo pipefail
cd "$(dirname "$0")/.."
ONLY="${1:-all}"
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
want() { [ "$ONLY" = all ] || [ "$ONLY" = "$1" ]; }
FB="npx -y firebase-tools"
command -v firebase >/dev/null 2>&1 && FB="firebase"

if want voice; then
  step "Record the Sarvam voice (paste your Sarvam key when asked; it is not saved)"
  if npm run -s voice -- 1; then
    npm run -s voice || echo "Voice stopped early. Finished lines are kept."
  else
    echo "Voice skipped. The phone's own voice will be used. Retry later with: bash scripts/ship.sh voice"
  fi
fi

if [ "$ONLY" = fola ]; then
  step "Record every line in the Fola voice (paste a Google AI Studio key when asked; it is not saved)"
  if npm run -s voice:fola -- 1; then npm run -s voice:fola || echo "Stopped early. Finished lines are kept."; fi
  echo "If Google stopped at its daily limit, run again with the lite model: GEMINI_TTS_MODEL=gemini-3.8-flash-lite-tts bash scripts/ship.sh fola"
fi

if want test || want deploy; then
  step "Run tests and evaluations"
  if ! npm test >/tmp/bw-test.log 2>&1; then
    grep -E "^not ok|^# (pass|fail)" /tmp/bw-test.log
    echo "Tests failed, so nothing was deployed."
    exit 1
  fi
  grep -E "^# (pass|fail)" /tmp/bw-test.log
  npm run -s eval | grep -E "Passed|Agent eval"
fi

if want deploy; then
  step "Deploy to https://b-wellness-prototype.web.app"
  cd ../BWellnessCoach-static-preview
  if ! $FB projects:list >/dev/null 2>&1; then
    echo "Firebase needs you to sign in again. A browser window will open."
    $FB login --reauth || $FB login
  fi
  $FB deploy --only hosting --project b-wellness-prototype || echo "Deploy failed. Send a screenshot to Claude."
  cd - >/dev/null
fi

if want push; then
  step "Push to GitHub"
  REPO="https://github.com/gowtham66867/BWellnessCoach.git"
  [ -d .git ] || git init -q -b main
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REPO"
  git add -A
  git -c user.name="Gowtham Ramachandra" -c user.email="gowtham66867@users.noreply.github.com" commit -q -m "B Wellness Coach: offline-first wellness agent" || true
  git push -u origin main || echo "Push failed. Create the empty public repo at https://github.com/new named BWellnessCoach, then run: bash scripts/ship.sh push"
fi
printf '\nFinished: %s\n' "$ONLY"
