import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SIX_PILLAR_RITUALS,
  recommendGlassesRitual,
  getRitualPhaseAtSecond,
  handleTempleGesture,
  buildRitualCompletionEntry,
  isPillarRecorded,
} from '../src/core/glassesRituals.mjs';
import { PROVENANCE } from '../src/core/memory.mjs';

test('six-pillar glasses rituals cover all 6 Wellness Atlas pillars with honest hardware boundaries', () => {
  const ids = SIX_PILLAR_RITUALS.map((r) => r.id).sort();
  assert.deepEqual(ids, ['belonging', 'environment', 'exercise', 'food', 'sleep', 'stress']);

  for (const r of SIX_PILLAR_RITUALS) {
    assert.ok(r.durationSec > 0 && r.durationSec <= 60, `unexpected duration for ${r.id}`);
    assert.ok(r.phases.length >= 2, `missing audio phases for ${r.id}`);
    assert.ok(
      r.provenance === PROVENANCE.APP_TIMER || r.provenance === PROVENANCE.USER_ENTERED,
      `invalid provenance for ${r.id}`,
    );
    assert.ok(r.hardwareBoundary && r.hardwareBoundary.length > 20, `missing hardware boundary for ${r.id}`);
    // Guardrail: never claim physiological measurement, diagnosis, or verified air/water safety
    assert.doesNotMatch(r.completionSummary, /heart rate measured|air is safe|water is safe|diagnosed/i);
  }
});

test('recommendGlassesRitual adapts to time-of-day and local snapshot without fabricating entries', () => {
  // Morning with empty snapshot -> recommends sleep first, 0/6 logged
  const morning = recommendGlassesRitual({ snapshot: {}, hour: 8 });
  assert.equal(morning.window, 'morning');
  assert.equal(morning.recordedCount, 0);
  assert.equal(morning.total, 6);
  assert.equal(morning.ritual.id, 'sleep');

  // Midday with environment logged -> environment counts as recorded, next is food; legacy screen stays outside core 6
  const midday = recommendGlassesRitual({
    snapshot: { environment: { status: 'recorded' } },
    hour: 13,
  });
  assert.equal(midday.window, 'midday');
  assert.equal(isPillarRecorded('environment', { environment: { status: 'recorded' } }), true);
  assert.equal(isPillarRecorded('environment', { screen: { status: 'recorded' } }), false);
  assert.equal(midday.recordedCount, 1);
  assert.equal(midday.ritual.id, 'food');

  // Evening with belonging logged -> recommends sleep
  const evening = recommendGlassesRitual({
    snapshot: { belonging: { status: 'recorded' } },
    hour: 21,
  });
  assert.equal(evening.window, 'evening');
  assert.equal(evening.ritual.id, 'sleep');
});

test('getRitualPhaseAtSecond steps cleanly across guided audio phases and clamps bounds', () => {
  const p0 = getRitualPhaseAtSecond('stress', 0);
  assert.equal(p0.remainingSec, 36);
  assert.match(p0.label, /Inhale/i);

  const p5 = getRitualPhaseAtSecond('stress', 5);
  assert.equal(p5.remainingSec, 31);
  assert.match(p5.label, /Hold/i);

  const pEnd = getRitualPhaseAtSecond('stress', 999);
  assert.equal(pEnd.remainingSec, 0);
  assert.equal(pEnd.progress, 1);
});

test('handleTempleGesture routes simulated temple gestures with explicit stand-in provenance', () => {
  const g1 = handleTempleGesture('single-tap', { snapshot: {}, hour: 16 });
  assert.equal(g1.ok, true);
  assert.equal(g1.action, 'start-ritual');
  assert.equal(g1.ritualId, 'stress');
  assert.equal(g1.provenance, 'simulated-glasses-gesture');

  const g2 = handleTempleGesture('double-tap', { snapshot: {}, hour: 16 });
  assert.equal(g2.ok, true);
  assert.equal(g2.action, 'start-eye-break');
  assert.equal(g2.provenance, 'simulated-glasses-gesture');

  const g3 = handleTempleGesture('long-press', { snapshot: {}, hour: 16 });
  assert.equal(g3.ok, true);
  assert.equal(g3.action, 'speak-brief');

  const gBad = handleTempleGesture('triple-tap');
  assert.equal(gBad.ok, false);
});

test('buildRitualCompletionEntry logs $0.00 localOnly entries with honest provenance', () => {
  const entry = buildRitualCompletionEntry('exercise');
  assert.equal(entry.pillar, 'exercise');
  assert.equal(entry.provenance, PROVENANCE.APP_TIMER);
  assert.equal(entry.localOnly, true);
  assert.equal(entry.costUsd, 0);
  assert.equal(buildRitualCompletionEntry('nonexistent'), null);
});

test('UI, CSS, and SW precache include 6-pillar glasses deck & stand-in guardrails in both builds', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="glasses-ritual-grid"/);
    assert.match(html, /id="ritual-runner"[^>]*hidden/);
    assert.match(html, /simulated-glasses-gesture · phone stand-in/);
    assert.match(html, /id="autopilot-nudge-toggle"/);
    assert.doesNotMatch(html, /id="autopilot-nudge-toggle"[^>]*checked/);
  }
  const swPub = fs.readFileSync('BWellnessCoach/public/sw.js', 'utf8');
  const swPrev = fs.readFileSync('BWellnessCoach-static-preview/sw.js', 'utf8');
  assert.equal(swPub, swPrev);
  assert.match(swPub, /glassesRituals\.mjs/);
});

test('regression: Open details targets exist in both HTML builds and app.mjs calls activateTab (never undefined setActiveTab)', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    for (const ritual of SIX_PILLAR_RITUALS) {
      const targetId = ritual.focusSelector.replace(/^#/, '');
      assert.match(
        html,
        new RegExp(`id="${targetId}"`),
        `Missing Open details target #${targetId} for ${ritual.id} in ${htmlPath}`,
      );
    }
    assert.match(html, /class="editorial-hero"/);
    assert.match(html, /class="glasses-hero-svg"/);
    assert.match(html, /Companion UI Visual · No Glasses Display/);
  }

  for (const appPath of ['BWellnessCoach/public/app.mjs', 'BWellnessCoach-static-preview/app.mjs']) {
    const appSrc = fs.readFileSync(appPath, 'utf8');
    assert.doesNotMatch(appSrc, /\bsetActiveTab\s*\(/, `Undefined setActiveTab found in ${appPath}`);
    assert.match(appSrc, /activateTab\('pillars'\)/);
  }
});

test('bright Sunlit Optical Vitality theme is synced with light color-scheme and zero dark-panel leftovers', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /<meta name="color-scheme" content="light" \/>/);
    assert.match(html, /<meta name="theme-color" content="#f4f7f6" \/>/);
  }
  const cssPub = fs.readFileSync('BWellnessCoach/public/styles.css', 'utf8');
  const cssPrev = fs.readFileSync('BWellnessCoach-static-preview/styles.css', 'utf8');
  assert.equal(cssPub, cssPrev);
  assert.match(cssPub, /--bg:\s*#f4f7f6/);
  assert.match(cssPub, /--text:\s*#0b1930/);
  assert.doesNotMatch(cssPub, /#0b0e16/);
});

test('all six pillars explicitly tie to B glasses (Actual / Stub / Future) in UI and PM docs', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const matches = html.match(/<strong>B Glasses Angle:<\/strong>/g) || [];
    assert.ok(matches.length >= 6, `Expected at least 6 explicit B Glasses Angle callouts in ${htmlPath}`);
  }
  const jtbd = fs.readFileSync('BWellnessCoach/docs/01_JTBD_AND_HYPOTHESES.md', 'utf8');
  assert.match(jtbd, /Bounded Six-Pillar B-Glasses Interaction Matrix \(Actual vs\. Stub vs\. Future\)/);
});

test('regression: UI distinguishes 6 Core Health Pillars from 3 Supporting Legacy Categories without dropping data', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /6 Core Health Pillars/);
    assert.match(html, /3 Supporting Legacy Categories/);
  }
  for (const appPath of ['BWellnessCoach/public/app.mjs', 'BWellnessCoach-static-preview/app.mjs']) {
    const appSrc = fs.readFileSync(appPath, 'utf8');
    assert.match(appSrc, /CORE_SIX_PILLAR_IDS = \['food', 'exercise', 'sleep', 'stress', 'belonging', 'environment'\]/);
    assert.match(appSrc, /Supporting Note \(Legacy\)/);
    assert.match(appSrc, /NEXT_ACTION_PRIORITY\.includes\(p\.id\)/);
  }
});
