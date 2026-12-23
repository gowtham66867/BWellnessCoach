import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildHydrationSummary,
  removeMealDraftItem,
  upsertRecentMeal,
  buildUserLabelMacroEntry,
  buildManualWorkoutEntry,
  summarizeWorkouts,
  buildSleepWindowEntry,
  computeSleepConsistency,
  getBreathCadenceDuration,
  getBreathStepAtSecond,
  computeConnectionHabitStrength,
  isAccidentalEmptyConceptNote,
  classifyDatedExternalAqi,
  summarizeLabelMacros,
  buildSleepSchedule,
  STRESS_MEDITATION_AND_EYE_MODES,
  MEDITATION_SAFETY_NOTE,
  FICTIONAL_OWNERS_CIRCLE_PROMPTS,
  COMMUNITY_CONCEPT_DISCLAIMER,
  buildLocalCommunityCheckIn,
  buildSupplementEntry,
  STRESS_AUDIO_OPTIONS,
  buildStressCheckInEntry,
  buildMealOilNote,
  buildEatingWindowEntry,
} from '../src/core/pillarFeatures.mjs';

test('Food: Cal AI-inspired hydration counter & explicit label macros never guess missing fields or invent RDA targets', () => {
  const h = buildHydrationSummary(3);
  assert.equal(h.glasses, 3);
  assert.equal(h.approxMl, 750);
  assert.match(h.note, /No personalized fluid target/i);

  // Rejects empty/all-unknown
  const empty = buildUserLabelMacroEntry({ label: 'Dal', proteinG: '', carbsG: '', fatG: '' });
  assert.equal(empty.ok, false);

  // Partial macros -> keeps kcal null (unknown) and never claims adequacy
  const partial = buildUserLabelMacroEntry({ label: 'Paneer label', proteinG: '18', carbsG: '', fatG: '' });
  assert.equal(partial.ok, true);
  assert.equal(partial.entry.proteinG, 18);
  assert.equal(partial.entry.carbsG, null);
  assert.equal(partial.entry.kcalFromUserMacros, null);
  assert.equal(partial.entry.kcalProvenance, 'unknown-incomplete-macros');
  assert.equal(partial.entry.adequacyClaim, 'none');

  // All 3 user-entered macros -> computes kcal with explicit provenance
  const full = buildUserLabelMacroEntry({ label: 'Chana 100g', proteinG: 20, carbsG: 60, fatG: 5, fiberG: 12 });
  assert.equal(full.ok, true);
  assert.equal(full.entry.kcalFromUserMacros, 20 * 4 + 60 * 4 + 5 * 9);
  assert.equal(full.entry.kcalProvenance, 'calculated-from-user-entered-macros');
});

test('Exercise: Strava-inspired manual RPE workout calculates sensor-free sRPE load', () => {
  const bad = buildManualWorkoutEntry({ activity: 'Run', durationMin: 0, rpe: 5 });
  assert.equal(bad.ok, false);

  const w1 = buildManualWorkoutEntry({ activity: 'Run', durationMin: 30, rpe: 7, splitsNote: '4x3m brisk' });
  assert.equal(w1.ok, true);
  assert.equal(w1.entry.effortLoad, 210);
  assert.equal(w1.entry.effortBand, 'Hard');
  assert.match(w1.entry.sensorNote, /no GPS/i);

  const summary = summarizeWorkouts([w1.entry]);
  assert.equal(summary.sessions, 1);
  assert.equal(summary.totalMin, 30);
  assert.equal(summary.totalLoad, 210);
  assert.equal(summary.avgRpe, 7);
});

test('Sleep: self-reported bedtime/wake calculator handles midnight wrap and consistency spread', () => {
  const n1 = buildSleepWindowEntry({ bedtime: '23:00', wakeTime: '06:30', readiness: 4 });
  assert.equal(n1.ok, true);
  assert.equal(n1.entry.durationHours, 7.5);
  assert.match(n1.entry.hardwareNote, /never wear glasses overnight/i);

  const n2 = buildSleepWindowEntry({ bedtime: '00:00', wakeTime: '07:00', readiness: 3 });
  assert.equal(n2.ok, true);
  assert.equal(n2.entry.durationHours, 7);

  const cons = computeSleepConsistency([n1.entry, n2.entry]);
  assert.equal(cons.nights, 2);
  assert.equal(cons.avgHours, 7.3);
  assert.equal(cons.bedtimeSpreadMin, 60);
});

test('Stress: Breathly-inspired multi-cadence engine steps accurately across Box, 4-7-8, and Sigh', () => {
  assert.equal(getBreathCadenceDuration('box'), 48);
  assert.equal(getBreathCadenceDuration('calm478'), 38);
  assert.equal(getBreathCadenceDuration('sigh'), 36);

  const s0 = getBreathStepAtSecond('calm478', 0);
  assert.equal(s0.label, 'Inhale');
  const s5 = getBreathStepAtSecond('calm478', 5);
  assert.equal(s5.label, 'Hold');
  const s12 = getBreathStepAtSecond('calm478', 12);
  assert.equal(s12.label, 'Exhale');
});

test('Belongingness: Loop-inspired flexible habit-strength rewards consistency without brittle zeroing', () => {
  const now = '2026-12-22T12:00:00.000Z';
  const empty = computeConnectionHabitStrength([], now);
  assert.equal(empty.scorePct, 0);

  const notes = [
    { timestamp: '2026-12-22T09:00:00.000Z' },
    { timestamp: '2026-12-20T09:00:00.000Z' }, // skipped Dec 21
    { timestamp: '2026-12-19T09:00:00.000Z' },
  ];
  const st = computeConnectionHabitStrength(notes, now);
  assert.equal(st.activeDays14d, 3);
  assert.ok(st.scorePct > 20 && st.scorePct <= 100);
});

test('Environment: OpenAQ-inspired AQI classifier requires dated external source and never verifies safety', () => {
  const missing = classifyDatedExternalAqi({ aqiValue: 90, sourceName: '', observedDate: '' });
  assert.equal(missing.ok, false);

  const ok = classifyDatedExternalAqi({ aqiValue: 145, sourceName: 'OpenAQ / CPCB', observedDate: '2026-12-22' });
  assert.equal(ok.ok, true);
  assert.match(ok.band, /101–200/);
  assert.equal(ok.provenance, 'external-user-entered-source');
  assert.match(ok.safetyDisclaimer, /cannot verify real-time air or water safety/i);
});

test('6-pillar power tools UI and SW precache are synced across public and static preview', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    for (const id of ['food-rda-section', 'exercise-rpe-section', 'sleep-window-section', 'stress-breath-section', 'belonging-strength-box', 'env-aqi-section']) {
      assert.match(html, new RegExp(`id="${id}"`), `Missing #${id} in ${htmlPath}`);
    }
  }
  const swPub = fs.readFileSync('BWellnessCoach/public/sw.js', 'utf8');
  const swPrev = fs.readFileSync('BWellnessCoach-static-preview/sw.js', 'utf8');
  assert.match(swPub, /pillarFeatures\.mjs/);
  assert.equal(swPub, swPrev);
});

test('Cronometer-inspired macro breakdown keeps missing fields unknown (not 0) and rejects photo/barcode claims', () => {
  const m1 = buildUserLabelMacroEntry({ label: 'Oats label', proteinG: 10, carbsG: 50, fatG: '' }).entry;
  const sum = summarizeLabelMacros([m1]);
  assert.equal(sum.itemCount, 1);
  assert.equal(sum.knownProteinG, 10);
  assert.equal(sum.knownCarbsG, 50);
  assert.equal(sum.knownFatG, null); // unknown, never 0
  assert.equal(sum.incompleteCount, 1);
  assert.match(sum.disclaimer, /No barcode\/OCR measurement/i);
});

test('Apple Watch-inspired multi-schedule sleep planner validates days and disclaims glasses alarms/sensing', () => {
  assert.equal(buildSleepSchedule({ label: 'Weekdays', days: [], bedtime: '23:00', wakeTime: '06:30' }).ok, false);
  const res = buildSleepSchedule({ label: 'Weekdays', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], bedtime: '23:00', wakeTime: '06:30' });
  assert.equal(res.ok, true);
  assert.equal(res.schedule.plannedHours, 7.5);
  assert.match(res.schedule.hardwareDisclaimer, /no B-glasses sleep\/vitals sensing/i);
  assert.match(res.schedule.hardwareDisclaimer, /guaranteed background alarms/i);
});

test('NCCIH meditation & eye-soothing modes flag seated-only glasses-off practice and make no guaranteed claims', () => {
  assert.ok(STRESS_MEDITATION_AND_EYE_MODES.length >= 6);
  const palming = STRESS_MEDITATION_AND_EYE_MODES.find((m) => m.id === 'eye-warm-palming');
  assert.equal(palming.safeWhileMoving, false);
  assert.match(palming.safetyTag, /remove glasses first/i);
  assert.match(MEDITATION_SAFETY_NOTE, /no guaranteed/i);
});

test('Fictional B Frame Owners Circle concept stays offline-only with zero transmission or membership gate', () => {
  assert.ok(FICTIONAL_OWNERS_CIRCLE_PROMPTS.length >= 5);
  assert.ok(FICTIONAL_OWNERS_CIRCLE_PROMPTS.every((p) => p.isFictionalConcept === true && p.verifiedMembers === false));
  assert.match(COMMUNITY_CONCEPT_DISCLAIMER, /no verified members/i);
  assert.match(COMMUNITY_CONCEPT_DISCLAIMER, /purchase verification/i);
  const noteRes = buildLocalCommunityCheckIn({ mode: 'owners-circle-concept', text: 'Audio walk test' });
  assert.equal(noteRes.ok, true);
  assert.equal(noteRes.note.transmitted, false);
  assert.equal(noteRes.note.verifiedMembers, false);
  assert.equal(noteRes.note.isFictionalConcept, true);
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="owners-circle-idea-form"/);
  }
});

test('Cal AI / OpenMacro-inspired itemized meal removal & recent-meal deduplication preserve honest unknowns', () => {
  const r1 = removeMealDraftItem(['2 rotis', 'dal', 'cucumber'], 1);
  assert.equal(r1.empty, false);
  assert.deepEqual(r1.foods, ['2 rotis', 'cucumber']);
  assert.equal(r1.itemsText, '2 rotis, cucumber');

  const rEmpty = removeMealDraftItem(['dal'], 0);
  assert.equal(rEmpty.empty, true);
  assert.equal(rEmpty.itemsText, '');

  let recents = [];
  recents = upsertRecentMeal(recents, { mealLabel: 'lunch', portion: 'moderate', itemsText: '2 rotis, dal' });
  recents = upsertRecentMeal(recents, { mealLabel: 'lunch', portion: 'moderate', itemsText: '2 rotis, dal' });
  assert.equal(recents.length, 1);

  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="recent-meals-strip"/);
    assert.match(html, /id="meal-draft-items"/);
    assert.match(html, /id="meal-photo-ref"[^>]*hidden/);
    assert.match(html, /id="btn-camera-to-meal"/);
    assert.match(html, /id="workout-watch-hr"/);
    assert.match(html, /Safari web apps cannot access Apple HealthKit/);
  }
});

test('Manual Apple Watch transcription fields stay null when blank and never claim live Watch connection', () => {
  const noWatch = buildManualWorkoutEntry({ activity: 'Walk', durationMin: 20, rpe: 4 });
  assert.equal(noWatch.ok, true);
  assert.equal(noWatch.entry.watchAvgHrBpm, null);
  assert.equal(noWatch.entry.watchDistanceKm, null);
  assert.equal(noWatch.entry.watchProvenance, 'not-entered');
  assert.equal(noWatch.entry.watchConnectionStatus, 'not-connected-safari-pwa-no-healthkit');

  const withWatch = buildManualWorkoutEntry({ activity: 'Run', durationMin: 25, rpe: 7, watchAvgHrBpm: 148, watchDistanceKm: 4.2 });
  assert.equal(withWatch.ok, true);
  assert.equal(withWatch.entry.watchAvgHrBpm, 148);
  assert.equal(withWatch.entry.watchDistanceKm, 4.2);
  assert.equal(withWatch.entry.watchProvenance, 'user-transcribed-from-watch-manual');
  assert.match(withWatch.entry.sensorNote, /not connected to Apple Watch/i);

  // Rejects out-of-range HR
  const badHr = buildManualWorkoutEntry({ activity: 'Run', durationMin: 25, rpe: 7, watchAvgHrBpm: 999 });
  assert.equal(badHr.ok, false);
});

test('Supplement/protein-shake log requires consumed amount, keeps unknown label values null, and gives no dosing advice', () => {
  const noAmt = buildSupplementEntry({ productName: 'Whey Isolate', amount: '' });
  assert.equal(noAmt.ok, false);
  assert.match(noAmt.error, /viewing a container does not prove intake/i);

  const ok = buildSupplementEntry({ productName: 'Whey Isolate', amount: '1 scoop', timing: 'Post-workout', labelProteinG: '' });
  assert.equal(ok.ok, true);
  assert.equal(ok.entry.labelProteinG, null);
  assert.equal(ok.entry.dosingAdvice, 'none');
  assert.match(ok.entry.containerDisclaimer, /No dosing advice/i);
});

test('Subjective stress check-in validates 1-5 scale, supports stoppable local audio, and disclaims voice/camera/Watch inference', () => {
  assert.equal(buildStressCheckInEntry({ level: 0 }).ok, false);
  const res = buildStressCheckInEntry({ level: 4, note: 'Busy afternoon', audioId: 'prerecorded-aditi' });
  assert.equal(res.ok, true);
  assert.equal(res.entry.levelLabel, 'Elevated');
  assert.equal(res.entry.provenance, 'user-entered-subjective');
  assert.match(res.entry.inferenceDisclaimer, /never inferred from voice tone, camera, or Apple Watch/i);
  assert.ok(STRESS_AUDIO_OPTIONS.some((a) => a.id === 'prerecorded-aditi'));

  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="supplement-log-form"/);
    assert.match(html, /id="stress-checkin-form"/);
    assert.match(html, /id="btn-stress-audio-stop"/);
    assert.match(html, /id="meal-oil-type"/);
    assert.match(html, /id="eating-window-form"/);
  }
});

test('Optional meal oil note allows skip/unknown, distinguishes used vs consumed, and never infers from photos', () => {
  const skipped = buildMealOilNote({});
  assert.equal(skipped.skipped, true);
  assert.match(skipped.summary, /unknown \/ skipped/i);

  const used = buildMealOilNote({ oilType: 'Mustard oil', oilAmount: '~1 tbsp', oilBasis: 'used-in-cooking' });
  assert.equal(used.skipped, false);
  assert.equal(used.inferredFromPhoto, false);
  assert.match(used.summary, /used in cooking \(actual consumed amount unknown\)/i);

  const consumed = buildMealOilNote({ oilType: 'Ghee', oilAmount: '1 tsp', oilBasis: 'estimated-consumed' });
  assert.match(consumed.summary, /user-estimated consumed/i);
});

test('Optional self-reported eating window supports skip/unknown and never prescribes fasting or claims circadian measurement', () => {
  const skipped = buildEatingWindowEntry({});
  assert.equal(skipped.ok, true);
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.entry.eatingSpanHours, null);
  assert.match(skipped.entry.circadianDisclaimer, /never prescribes fasting/i);

  const partial = buildEatingWindowEntry({ firstMealTime: '09:00', lastMealTime: '' });
  assert.equal(partial.ok, true);
  assert.equal(partial.entry.eatingSpanHours, null);

  const full = buildEatingWindowEntry({ firstMealTime: '08:30', lastMealTime: '19:30', note: 'Earlier dinner' });
  assert.equal(full.ok, true);
  assert.equal(full.entry.eatingSpanHours, 11);
  assert.equal(full.entry.prescribedFasting, false);
  assert.equal(full.entry.measuredCircadian, false);
});

test('regression: Owners Circle blank/whitespace idea is rejected and accidental empty record does not inflate connection strength', () => {
  const blank = buildLocalCommunityCheckIn({ mode: 'owners-circle-concept', text: '', prefix: 'Local concept idea:' });
  assert.equal(blank.ok, false);
  assert.match(blank.error, /enter a short local note or activity idea/i);

  const ws = buildLocalCommunityCheckIn({ mode: 'owners-circle-concept', text: '   \t\n ', prefix: 'Local concept idea:' });
  assert.equal(ws.ok, false);

  const barePrefix = buildLocalCommunityCheckIn({ mode: 'owners-circle-concept', text: 'Local concept idea:   ' });
  assert.equal(barePrefix.ok, false);

  // Accidental empty artifact is detected & ignored by strength score, while legitimate notes remain intact
  assert.equal(isAccidentalEmptyConceptNote({ text: 'Local concept idea: ' }), true);
  assert.equal(isAccidentalEmptyConceptNote({ text: 'Local concept idea: Sunset walk' }), false);

  const onlyAccidental = computeConnectionHabitStrength([
    { text: 'Local concept idea: ', timestamp: '2026-12-22T10:00:00.000Z' },
  ], '2026-12-22T12:00:00.000Z');
  assert.equal(onlyAccidental.scorePct, 0);
  assert.equal(onlyAccidental.activeDays14d, 0);

  const valid = buildLocalCommunityCheckIn({ mode: 'owners-circle-concept', text: 'Morning park walk', prefix: 'Local concept idea:' });
  assert.equal(valid.ok, true);
  assert.equal(valid.note.text, 'Local concept idea: Morning park walk');
});
