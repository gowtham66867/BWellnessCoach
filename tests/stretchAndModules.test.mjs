import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseRoutinePreferences,
  shortlistRoutines,
  getPoseJoints3D,
  projectPoint3D,
} from '../src/core/stretch3d.mjs';
import {
  parseOptionalNumber,
  computeNutritionSummary,
  DESTRESS_OPTIONS,
  COMMUNITY_PLACEHOLDER,
  buildEnvironmentEntry,
} from '../src/core/wellnessModules.mjs';
import { MemoryStore } from '../src/core/memory.mjs';

test('3D stretch NL refinement parses preferences and shortlists matching routines', () => {
  const prefs = parseRoutinePreferences('gentle neck and shoulder stretch 5 min seated, no floor');
  assert.equal(prefs.area, 'neck-shoulders');
  assert.equal(prefs.posture, 'seated');
  assert.equal(prefs.intensity, 'gentle');
  assert.equal(prefs.maxDurationMin, 5);
  assert.equal(prefs.excludeFloor, true);

  const list = shortlistRoutines(prefs);
  assert.ok(list.length >= 1);
  assert.equal(list[0].id, 'neck-shoulder-seated');
  assert.ok(list.every((r) => !r.requiresFloor && r.durationMin <= 5 && r.posture === 'seated'));
});

test('3D stretch skeleton joints and perspective projection produce finite coordinates', () => {
  const joints = getPoseJoints3D('arms-up', 0.25);
  assert.ok(joints.head && joints.handL && joints.handR);
  const p = projectPoint3D(joints.head, { yaw: 0.4, pitch: 0.12, zoom: 1, width: 280, height: 210 });
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.depth));
});

test('nutrition tracking distinguishes missing data (null) from explicit 0 and never claims adequacy', () => {
  assert.equal(parseOptionalNumber(''), null);
  assert.equal(parseOptionalNumber(null), null);
  assert.equal(parseOptionalNumber('0'), 0);
  assert.equal(parseOptionalNumber('24.5'), 24.5);

  const store = new MemoryStore();
  // Log protein=0 explicitly, leave vitamins/minerals/omega3 missing (null)
  store.addNutritionLog({ proteinG: 0, vitaminsCount: null, mineralsCount: null, omega3Mg: null });
  store.setNutritionTargets({ proteinG: 60, vitaminsCount: null, mineralsCount: null, omega3Mg: 500 });

  const sum = computeNutritionSummary(store.state.nutritionLogs, store.state.nutritionTargets);
  assert.equal(sum.totals.proteinG, 0);
  assert.equal(sum.totals.vitaminsCount, null);
  assert.equal(sum.totals.mineralsCount, null);
  assert.equal(sum.totals.omega3Mg, null);
  assert.equal(sum.targets.proteinG, 60);
  assert.equal(sum.targets.vitaminsCount, null);
  assert.match(sum.adequacyNote, /cannot determine.*adequate/i);
  assert.match(sum.adequacyNote, /No supplements are prescribed/i);
});

test('de-stress options include meditation, reading, walking, and humor', () => {
  const ids = DESTRESS_OPTIONS.map((o) => o.id);
  assert.deepEqual(ids, ['meditation', 'reading', 'walking', 'humor']);
});

test('community area is explicitly marked as an offline Wellness Atlas placeholder without unverified domain', () => {
  assert.equal(COMMUNITY_PLACEHOLDER.isPlaceholder, true);
  assert.equal(COMMUNITY_PLACEHOLDER.liveConnection, false);
  assert.equal(COMMUNITY_PLACEHOLDER.referenceUrl, undefined);
  assert.match(COMMUNITY_PLACEHOLDER.name, /Wellness Atlas/i);
  for (const p of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(p, 'utf8');
    assert.doesNotMatch(html, /thewellnessatlas\.com/i);
  }
});

test('environment air/water rejects undated or sourceless entries and never claims safety', () => {
  const missing = buildEnvironmentEntry({
    kind: 'air',
    reading: 'AQI 90',
    sourceName: '',
    observedDate: '',
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'missing_dated_source');

  const valid = buildEnvironmentEntry({
    kind: 'water',
    reading: 'TDS 85 ppm',
    sourceName: 'Home RO meter',
    observedDate: '2026-12-21',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.entry.safetyClaim, 'never-claimed-safe');
  assert.match(valid.entry.disclaimer, /never certifies air or water as safe/i);
});

test('camera start/stop releases MediaStream tracks cleanly', () => {
  const appSource = fs.readFileSync('BWellnessCoach/public/app.mjs', 'utf8');
  assert.match(appSource, /stopCameraTracks/);
  assert.match(appSource, /getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\)/);
  assert.match(appSource, /pagehide/);
});
