import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MemoryStore, PROVENANCE } from '../src/core/memory.mjs';
import { buildDailyBrief } from '../src/core/brief.mjs';
import { recommendGlassesRitual, isPillarRecorded } from '../src/core/glassesRituals.mjs';

test('regression: zero stale contradictory "original 6 app categories" copy across both builds; core/legacy semantics aligned', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.doesNotMatch(html, /original\s+(?:6|six)\s+app\s+categories/i, `Found stale copy in ${htmlPath}`);
    assert.match(html, /Both the Daily Brief and Ritual Studio <code>0\/6<\/code> counts track the same 6 Core Health Pillars/);
    assert.match(html, /Daily brief tracks the 6 core health pillars/);
  }

  // Core/legacy semantics: Stress + legacy Health + legacy Screen => 1/6 in both Brief & Rituals, Environment still unrecorded
  const store = new MemoryStore();
  store.addEntry({ pillar: 'stress', summary: 'Fictional stress note', provenance: PROVENANCE.USER_ENTERED });
  store.addEntry({ pillar: 'health', summary: 'Fictional HR 72', value: 72, unit: 'heartRate', provenance: PROVENANCE.USER_ENTERED });
  store.addEntry({ pillar: 'screen', summary: 'Eye timer done', provenance: PROVENANCE.APP_TIMER });

  const snap = store.getPillarSnapshot();
  const brief = buildDailyBrief(snap, { lang: 'en' });
  const ritual = recommendGlassesRitual({ snapshot: snap, hour: 13 });

  assert.equal(brief.loggedCount, 1);
  assert.equal(ritual.recordedCount, 1);
  assert.equal(isPillarRecorded('environment', snap), false);
  assert.equal(store.state.entries.find((e) => e.pillar === 'health').provenance, PROVENANCE.USER_ENTERED);
  assert.equal(store.state.entries.find((e) => e.pillar === 'screen').provenance, PROVENANCE.APP_TIMER);
});

test('regression: user-entered fields in meal, macro, workout, sleep schedule, and supplement innerHTML renders are HTML-escaped', () => {
  for (const appPath of ['BWellnessCoach/public/app.mjs', 'BWellnessCoach-static-preview/app.mjs']) {
    const src = fs.readFileSync(appPath, 'utf8');
    assert.doesNotMatch(src, /\$\{food\}/, `Unescaped food interpolation in ${appPath}`);
    assert.doesNotMatch(src, /\$\{m\.itemsText\}/, `Unescaped recent meal itemsText in ${appPath}`);
    assert.doesNotMatch(src, /\$\{m\.label\}/, `Unescaped macro label in ${appPath}`);
    assert.doesNotMatch(src, /\$\{w\.activity\}/, `Unescaped workout activity in ${appPath}`);
    assert.doesNotMatch(src, /\$\{s\.label\}/, `Unescaped sleep schedule label in ${appPath}`);
    assert.doesNotMatch(src, /\$\{s\.productName\}/, `Unescaped supplement productName in ${appPath}`);
    assert.match(src, /escapeHtml\(food\)/);
    assert.match(src, /escapeHtml\(m\.itemsText\)/);
    assert.match(src, /escapeHtml\(m\.label\)/);
    assert.match(src, /escapeHtml\(w\.activity\)/);
    assert.match(src, /escapeHtml\(s\.label\)/);
    assert.match(src, /escapeHtml\(s\.productName\)/);
  }
});

test('regression: meal draft item removal preserves optional oil note and tablist supports WAI-ARIA arrow/Home/End navigation', () => {
  for (const appPath of ['BWellnessCoach/public/app.mjs', 'BWellnessCoach-static-preview/app.mjs']) {
    const src = fs.readFileSync(appPath, 'utf8');
    assert.match(src, /const prevOilNote = pendingMealDraft\.oilNote;/);
    assert.match(src, /nextDraft\.oilNote = prevOilNote;/);
    assert.match(src, /btn\.setAttribute\('tabindex', active \? '0' : '-1'\)/);
    assert.match(src, /e\.key === 'ArrowRight'/);
    assert.match(src, /e\.key === 'ArrowLeft'/);
    assert.match(src, /e\.key === 'Home'/);
    assert.match(src, /e\.key === 'End'/);
  }
});
