/**
 * Six-Pillar Local-First Feature Engine (GitHub & Authoritative-Source Inspired).
 *
 * Original local-only implementation inspired by public open-source & product references:
 * 1. Food: NIH ODS / National Academies DRI-RDA educational reference + Cal AI / OpenNutriTracker-inspired
 *    explicit user-entered label macro logging (NEVER infers calories/adequacy from meal text or stub OCR).
 * 2. Exercise: Strava / wger / Skulpt-inspired manual workout + RPE (1-10) Foster sRPE load (no GPS/HR).
 * 3. Sleep: Self-reported bedtime/wake consistency calculator (no sleep stages; never wear glasses overnight).
 * 4. Stress: Breathly / Box-Breathing-Studio-inspired multi-cadence open-ear breathwork (Box, 4-7-8, Sigh).
 * 5. Belongingness: Loop Habit Tracker (iSoron/uhabits)-inspired flexible habit-strength score (offline only).
 * 6. Environment: OpenAQ / breathing-index-inspired dated external AQI band classifier (never claims safety).
 */

import { PROVENANCE } from './memory.mjs';

// ---------- 1. FOOD (Cal AI & Cronometer-Inspired Quick-Capture Hydration + Explicit Label Macros) ----------

export const HYDRATION_GLASS_ML = 250;

/**
 * Cal AI-inspired 1-tap hydration helper (user-entered only, local-first).
 * Never sets personalized hydration prescriptions; simply counts user-tapped glasses.
 */
export function buildHydrationSummary(glassesCount = 0) {
  const count = Math.max(0, Math.min(40, Math.floor(Number(glassesCount) || 0)));
  return {
    glasses: count,
    approxMl: count * HYDRATION_GLASS_ML,
    provenance: PROVENANCE.USER_ENTERED,
    note: 'User-tapped glass count only (~250 ml each). No personalized fluid target or sensor measurement.',
  };
}

/**
 * Cal AI / OpenMacro-inspired itemized meal-review helper: removes one food item
 * by index before confirmation, never inventing calories or nutrients.
 */
export function removeMealDraftItem(foods = [], index = -1) {
  const list = Array.isArray(foods) ? [...foods] : [];
  if (index < 0 || index >= list.length) {
    return { empty: list.length === 0, foods: list, itemsText: list.join(', ') };
  }
  list.splice(index, 1);
  return { empty: list.length === 0, foods: list, itemsText: list.join(', ') };
}

/**
 * OpenNutriTracker / OpenMacro-inspired local recent meals list (max 5, deduplicated).
 * Selecting a recent meal populates the review form only — never auto-logs.
 */
export function upsertRecentMeal(existing = [], { mealLabel = 'meal', portion = 'unspecified', itemsText = '' } = {}) {
  const cleanText = String(itemsText || '').trim().slice(0, 160);
  if (!cleanText) return Array.isArray(existing) ? existing.slice(0, 5) : [];
  const key = `${mealLabel}|${portion}|${cleanText.toLowerCase()}`;
  const filtered = (Array.isArray(existing) ? existing : []).filter(
    (m) => `${m.mealLabel}|${m.portion}|${String(m.itemsText || '').toLowerCase()}` !== key,
  );
  return [{ mealLabel, portion, itemsText: cleanText }, ...filtered].slice(0, 5);
}

function parseNonNegOrNull(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0 || n > 5000) return null;
  return Math.round(n * 10) / 10;
}

/**
 * Cal AI / OpenNutriTracker-inspired explicit label macro log.
 * Guardrail: NEVER infers calories or nutrients from meal descriptions or stub camera OCR.
 * Only calculates kcal when the user explicitly provides all 3 macros (protein, carbs, fat).
 */
export function buildUserLabelMacroEntry({ label = '', proteinG, carbsG, fatG, fiberG } = {}) {
  const cleanLabel = String(label || '').trim().slice(0, 120);
  const p = parseNonNegOrNull(proteinG);
  const c = parseNonNegOrNull(carbsG);
  const f = parseNonNegOrNull(fatG);
  const fib = parseNonNegOrNull(fiberG);

  if (!cleanLabel) {
    return { ok: false, error: 'Enter a food or label name first.' };
  }
  if (p === null && c === null && f === null && fib === null) {
    return {
      ok: false,
      error: 'Enter at least one known macro from the label (blank fields stay unknown — nothing is guessed).',
    };
  }

  const allThreeMacros = p !== null && c !== null && f !== null;
  const kcalFromUserMacros = allThreeMacros ? Math.round(p * 4 + c * 4 + f * 9) : null;
  const missingFields = [];
  if (p === null) missingFields.push('protein');
  if (c === null) missingFields.push('carbs');
  if (f === null) missingFields.push('fat');
  if (fib === null) missingFields.push('fiber');

  return {
    ok: true,
    entry: {
      id: `macro-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      proteinG: p,
      carbsG: c,
      fatG: f,
      fiberG: fib,
      kcalFromUserMacros,
      kcalProvenance: allThreeMacros ? 'calculated-from-user-entered-macros' : 'unknown-incomplete-macros',
      missingFields,
      provenance: PROVENANCE.USER_ENTERED,
      adequacyClaim: 'none',
      timestamp: new Date().toISOString(),
    },
  };
}

// ---------- 2. EXERCISE (Strava / wger / Skulpt-Inspired Manual RPE Workout Log) ----------

export const EXERCISE_TYPES = ['Walk', 'Run', 'Strength', 'Mobility', 'Cycling', 'Yoga'];

export function buildManualWorkoutEntry({ activity = 'Walk', durationMin, rpe, splitsNote = '', watchAvgHrBpm = '', watchDistanceKm = '' } = {}) {
  const act = EXERCISE_TYPES.includes(activity) ? activity : 'Walk';
  const dur = Math.round(Number(durationMin));
  const effort = Math.round(Number(rpe));
  if (!Number.isFinite(dur) || dur < 1 || dur > 600) {
    return { ok: false, error: 'Enter a realistic workout duration (1–600 minutes).' };
  }
  if (!Number.isFinite(effort) || effort < 1 || effort > 10) {
    return { ok: false, error: 'Select perceived exertion (RPE) from 1 (very easy) to 10 (max effort).' };
  }
  const rawHr = watchAvgHrBpm === '' || watchAvgHrBpm === null || watchAvgHrBpm === undefined ? null : Math.round(Number(watchAvgHrBpm));
  const rawDist = watchDistanceKm === '' || watchDistanceKm === null || watchDistanceKm === undefined ? null : Math.round(Number(watchDistanceKm) * 100) / 100;
  if (rawHr !== null && (!Number.isFinite(rawHr) || rawHr < 30 || rawHr > 240)) {
    return { ok: false, error: 'Optional Watch Avg HR must be 30–240 bpm (or leave blank as unknown).' };
  }
  if (rawDist !== null && (!Number.isFinite(rawDist) || rawDist <= 0 || rawDist > 200)) {
    return { ok: false, error: 'Optional Distance must be 0.1–200 km (or leave blank as unknown).' };
  }
  const effortLoad = dur * effort; // Foster session-RPE (sRPE) arbitrary units, sensor-free
  const band = effort <= 3 ? 'Easy / Recovery' : effort <= 6 ? 'Moderate' : effort <= 8 ? 'Hard' : 'Very Hard';
  const hasWatchManual = rawHr !== null || rawDist !== null;
  return {
    ok: true,
    entry: {
      id: `wk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      activity: act,
      durationMin: dur,
      rpe: effort,
      effortBand: band,
      effortLoad,
      splitsNote: String(splitsNote || '').trim().slice(0, 140),
      watchAvgHrBpm: rawHr,
      watchDistanceKm: rawDist,
      watchProvenance: hasWatchManual ? 'user-transcribed-from-watch-manual' : 'not-entered',
      watchConnectionStatus: 'not-connected-safari-pwa-no-healthkit',
      provenance: PROVENANCE.USER_ENTERED,
      sensorNote: hasWatchManual
        ? 'Self-reported sRPE + manual Watch transcription (not connected to Apple Watch / HealthKit).'
        : 'Self-reported sRPE (no GPS, HR, or calorie sensor).',
      timestamp: new Date().toISOString(),
    },
  };
}

export function summarizeWorkouts(logs = []) {
  const list = Array.isArray(logs) ? logs : [];
  const totalMin = list.reduce((s, w) => s + (Number(w.durationMin) || 0), 0);
  const totalLoad = list.reduce((s, w) => s + (Number(w.effortLoad) || 0), 0);
  const avgRpe = list.length ? Math.round((list.reduce((s, w) => s + (Number(w.rpe) || 0), 0) / list.length) * 10) / 10 : null;
  return { sessions: list.length, totalMin, totalLoad, avgRpe };
}

// ---------- 3. SLEEP (Self-Reported Bedtime/Wake Window & Consistency Calculator) ----------

function parseHHMM(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function buildSleepWindowEntry({ bedtime, wakeTime, readiness = 3 } = {}) {
  const bedMin = parseHHMM(bedtime);
  const wakeMin = parseHHMM(wakeTime);
  if (bedMin === null || wakeMin === null) {
    return { ok: false, error: 'Enter valid bedtime and wake time (HH:MM).' };
  }
  let durationMin = wakeMin - bedMin;
  if (durationMin <= 0) durationMin += 24 * 60;
  if (durationMin < 30 || durationMin > 18 * 60) {
    return { ok: false, error: 'Check bedtime and wake time (expected 0.5–18 hours).' };
  }
  const ready = Math.max(1, Math.min(5, Math.round(Number(readiness) || 3)));
  return {
    ok: true,
    entry: {
      id: `slp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bedtime: String(bedtime).trim(),
      wakeTime: String(wakeTime).trim(),
      bedMinutesFromMidnight: bedMin,
      durationHours: Math.round((durationMin / 60) * 10) / 10,
      readiness: ready,
      provenance: PROVENANCE.USER_ENTERED,
      hardwareNote: 'Self-reported only. Sleep stages are unknown; never wear glasses overnight.',
      timestamp: new Date().toISOString(),
    },
  };
}

export function computeSleepConsistency(logs = []) {
  const list = Array.isArray(logs) ? logs : [];
  if (list.length === 0) return { nights: 0, avgHours: null, bedtimeSpreadMin: null };
  const avgHours = Math.round((list.reduce((s, x) => s + (Number(x.durationHours) || 0), 0) / list.length) * 10) / 10;
  if (list.length < 2) return { nights: list.length, avgHours, bedtimeSpreadMin: 0 };
  // Normalize evening bedtimes around midnight (e.g., 22:00 -> -120, 01:00 -> +60)
  const norm = list.map((x) => {
    const m = Number(x.bedMinutesFromMidnight) || 0;
    return m >= 12 * 60 ? m - 24 * 60 : m;
  });
  const spread = Math.max(...norm) - Math.min(...norm);
  return { nights: list.length, avgHours, bedtimeSpreadMin: spread };
}

// ---------- 4. STRESS (Breathly / Box-Breathing-Studio-Inspired Multi-Cadence Engine) ----------

export const BREATH_CADENCES = {
  box: {
    id: 'box',
    name: 'Box Breathing (4-4-4-4)',
    cycles: 3,
    steps: [
      { label: 'Inhale', sec: 4, cue: 'Breathe in steadily for four seconds.' },
      { label: 'Hold', sec: 4, cue: 'Hold gently.' },
      { label: 'Exhale', sec: 4, cue: 'Exhale smoothly for four seconds.' },
      { label: 'Hold Empty', sec: 4, cue: 'Pause softly before the next breath.' },
    ],
  },
  calm478: {
    id: 'calm478',
    name: 'Calm Downshift (4-7-8)',
    cycles: 2,
    steps: [
      { label: 'Inhale', sec: 4, cue: 'Inhale quietly through your nose for four seconds.' },
      { label: 'Hold', sec: 7, cue: 'Hold comfortably.' },
      { label: 'Exhale', sec: 8, cue: 'Long, relaxed exhale for eight seconds.' },
    ],
  },
  sigh: {
    id: 'sigh',
    name: 'Physiological Sigh (2-1-6)',
    cycles: 4,
    steps: [
      { label: 'Inhale', sec: 2, cue: 'Deep inhale.' },
      { label: 'Top-up Sip', sec: 1, cue: 'Quick second sip of air.' },
      { label: 'Long Exhale', sec: 6, cue: 'Slow, full exhale.' },
    ],
  },
};

export function getBreathCadenceDuration(cadenceId) {
  const c = BREATH_CADENCES[cadenceId];
  if (!c) return 0;
  return c.cycles * c.steps.reduce((s, st) => s + st.sec, 0);
}

export function getBreathStepAtSecond(cadenceId, elapsedSec) {
  const c = BREATH_CADENCES[cadenceId];
  if (!c) return null;
  const totalSec = getBreathCadenceDuration(cadenceId);
  const clamped = Math.max(0, Math.min(totalSec, Math.floor(Number(elapsedSec) || 0)));
  const cycleLen = c.steps.reduce((s, st) => s + st.sec, 0);
  const cycleIdx = Math.min(c.cycles - 1, Math.floor(clamped / cycleLen));
  let offset = clamped % cycleLen;
  if (clamped >= totalSec) {
    const last = c.steps[c.steps.length - 1];
    return { ...last, cycle: c.cycles, totalCycles: c.cycles, remainingSec: 0, progress: 1 };
  }
  for (const st of c.steps) {
    if (offset < st.sec) {
      return {
        ...st,
        cycle: cycleIdx + 1,
        totalCycles: c.cycles,
        remainingSec: totalSec - clamped,
        progress: clamped / totalSec,
      };
    }
    offset -= st.sec;
  }
  return null;
}

// ---------- 5. BELONGINGNESS (Loop Habit Tracker-Inspired Flexible Habit Strength) ----------

export function isAccidentalEmptyConceptNote(item) {
  const text = String(item?.text ?? item ?? '').trim();
  return text === '' || /^Local concept idea:\s*$/i.test(text);
}

/**
 * Inspired by iSoron/uhabits (Loop Habit Tracker): computes a flexible 0–100%
 * exponential habit-strength score from local check-in dates over a 14-day window
 * so one missed day never resets progress to zero. 100% offline.
 */
export function computeConnectionHabitStrength(notes = [], nowIso = new Date().toISOString()) {
  const list = (Array.isArray(notes) ? notes : []).filter((item) => !isAccidentalEmptyConceptNote(item));
  if (list.length === 0) return { scorePct: 0, activeDays14d: 0, totalLogs: 0 };
  const nowDay = Math.floor(new Date(nowIso).getTime() / 86400000);
  const daySet = new Set();
  for (const item of list) {
    const t = new Date(item.timestamp || nowIso).getTime();
    if (Number.isFinite(t)) daySet.add(Math.floor(t / 86400000));
  }
  let score = 0;
  let activeDays14d = 0;
  const decay = 0.85;
  for (let offset = 13; offset >= 0; offset -= 1) {
    const hit = daySet.has(nowDay - offset) ? 1 : 0;
    if (hit) activeDays14d += 1;
    score = score * decay + hit * (1 - decay);
  }
  return {
    scorePct: Math.min(100, Math.round(score * 100)),
    activeDays14d,
    totalLogs: list.length,
  };
}

// ---------- 6. ENVIRONMENT (OpenAQ-Inspired Dated External AQI Reference Band) ----------

/**
 * Classifies a user-entered, dated, sourced external AQI integer into standard
 * reference bands. NEVER claims air is safe without a dated source or via camera/glasses.
 */
export function classifyDatedExternalAqi({ aqiValue, sourceName, observedDate } = {}) {
  const src = String(sourceName || '').trim();
  const dt = String(observedDate || '').trim();
  const val = Math.round(Number(aqiValue));
  if (!src || !dt) {
    return {
      ok: false,
      error: 'External source name and observed date are required (glasses cannot measure air quality).',
    };
  }
  if (!Number.isFinite(val) || val < 0 || val > 999) {
    return { ok: false, error: 'Enter a valid reported AQI number (0–999).' };
  }
  let band = 'Good (0–50)';
  let habitTip = 'Reported AQI is in the low band; outdoor walk is typical if local conditions feel comfortable.';
  if (val > 200) {
    band = 'Very Poor / Very Unhealthy (201+)';
    habitTip = 'Reported AQI is elevated; consider indoor mobility/stretching and check official local advisories.';
  } else if (val > 100) {
    band = 'Moderate–Poor / Sensitive (101–200)';
    habitTip = 'Reported AQI is moderate-to-high; consider shorter outdoor exposure or indoor exercise.';
  } else if (val > 50) {
    band = 'Satisfactory / Moderate (51–100)';
    habitTip = 'Reported AQI is moderate; standard outdoor activity is typical for most adults.';
  }
  return {
    ok: true,
    band,
    aqiValue: val,
    sourceName: src,
    observedDate: dt,
    habitTip,
    provenance: 'external-user-entered-source',
    safetyDisclaimer: 'Based solely on your dated external reading; this app cannot verify real-time air or water safety.',
  };
}

// ---------- 7. CRONOMETER-INSPIRED EXPLICIT NUTRIENT BREAKDOWN SUMMARY (NO INFERENCE) ----------

export function summarizeLabelMacros(logs = []) {
  const list = Array.isArray(logs) ? logs : [];
  const sumKnown = (key) => {
    const vals = list.map((m) => m[key]).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (vals.length === 0) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) * 10) / 10;
  };
  const incompleteCount = list.filter((m) => Array.isArray(m.missingFields) && m.missingFields.length > 0).length;
  return {
    itemCount: list.length,
    knownProteinG: sumKnown('proteinG'),
    knownCarbsG: sumKnown('carbsG'),
    knownFatG: sumKnown('fatG'),
    knownFiberG: sumKnown('fiberG'),
    incompleteCount,
    disclaimer: 'Totals include user-entered label values only; missing fields remain unknown (not 0). No barcode/OCR measurement.',
  };
}

// ---------- 8. APPLE WATCH-INSPIRED MULTI-SCHEDULE SLEEP PLANNER (LOCAL REFERENCE ONLY) ----------

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function buildSleepSchedule({ label = '', days = [], bedtime, wakeTime } = {}) {
  const cleanLabel = String(label || '').trim().slice(0, 60);
  const validDays = (Array.isArray(days) ? days : []).filter((d) => WEEKDAYS.includes(d));
  const bedMin = parseHHMM(bedtime);
  const wakeMin = parseHHMM(wakeTime);
  if (!cleanLabel) return { ok: false, error: 'Enter a schedule name (e.g., Weekdays or Weekends).' };
  if (validDays.length === 0) return { ok: false, error: 'Select at least one day of the week.' };
  if (bedMin === null || wakeMin === null) return { ok: false, error: 'Enter valid bedtime and wake time (HH:MM).' };
  let durationMin = wakeMin - bedMin;
  if (durationMin <= 0) durationMin += 24 * 60;
  return {
    ok: true,
    schedule: {
      id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      days: validDays,
      bedtime: String(bedtime).trim(),
      wakeTime: String(wakeTime).trim(),
      plannedHours: Math.round((durationMin / 60) * 10) / 10,
      provenance: 'user-entered-local-schedule',
      hardwareDisclaimer: 'Local reference schedule only: no B-glasses sleep/vitals sensing or guaranteed background alarms. Remove glasses before sleep.',
    },
  };
}

// ---------- 9. NCCIH MEDITATION TYPES & GLASSES-SUITABLE EYE-SOOTHING MODES ----------

export const STRESS_MEDITATION_AND_EYE_MODES = [
  {
    id: 'nccih-breath',
    category: 'Meditation (NCCIH)',
    name: 'Open-Ear Breath Attention',
    safeWhileMoving: true,
    safetyTag: 'Eyes open · safe while walking or seated',
    cue: 'Notice the natural rhythm of your breath without forcing it. If your mind wanders, gently return to the next exhale.',
  },
  {
    id: 'nccih-sound',
    category: 'Meditation (NCCIH)',
    name: 'Ambient Sound Attention',
    safeWhileMoving: true,
    safetyTag: 'Eyes open · safe while walking or seated',
    cue: 'Listen through your open-ear space and quietly name three distinct ambient sounds around you without judging them.',
  },
  {
    id: 'nccih-present',
    category: 'Meditation (NCCIH)',
    name: 'Present-Moment 3-2-1 Grounding',
    safeWhileMoving: true,
    safetyTag: 'Eyes open · safe while walking or seated',
    cue: 'Notice three things you see in the distance, two sounds you hear, and one steady point of physical contact.',
  },
  {
    id: 'eye-soft-gaze',
    category: 'Eye Soothing',
    name: 'Soft Peripheral Horizon Gaze',
    safeWhileMoving: true,
    safetyTag: 'Eyes open · safe while standing or seated',
    cue: 'Let your focus soften past screen edges toward a wider horizon and relax your brow for a few slow breaths.',
  },
  {
    id: 'eye-slow-blink',
    category: 'Eye Soothing',
    name: 'Gentle 10-Blink Reset',
    safeWhileMoving: true,
    safetyTag: 'Gentle · stop anytime',
    cue: 'Close and open your eyes slowly ten times without squeezing, letting your eyelids rest briefly on each blink.',
  },
  {
    id: 'eye-warm-palming',
    category: 'Eye Soothing',
    name: 'Warm Palming Pause (Glasses Off)',
    safeWhileMoving: false,
    safetyTag: 'Seated only · remove glasses first',
    cue: 'While seated safely, set your glasses down, rub your palms warm, and cup them gently over closed eyes with zero pressure.',
  },
];

export const MEDITATION_SAFETY_NOTE =
  'Optional, stoppable mindfulness & eye-soothing prompts informed by NCCIH (breath, sound, present-moment attention). No guaranteed clinical or therapeutic benefits.';

// ---------- 10. GLASSES COMMUNITY & FICTIONAL "B FRAME OWNERS CIRCLE" CONCEPT ----------

export const FICTIONAL_OWNERS_CIRCLE_PROMPTS = [
  {
    id: 'circle-walk',
    title: 'Sunset Open-Ear Audio Walk',
    activityType: 'Fun Activity',
    glassesFeature: 'Open-ear ambient awareness (no headphones blocking traffic)',
    prompt: 'Take a 15-minute screen-free evening walk and note three calming ambient sounds you noticed.',
    isFictionalConcept: true,
    verifiedMembers: false,
  },
  {
    id: 'circle-202020',
    title: '20-20-20 Optical Desk Challenge',
    activityType: 'Meaningful Solution',
    glassesFeature: 'Signature eyewear break cadence',
    prompt: 'Complete an afternoon 20-second distance gaze reset and log a voluntary local note.',
    isFictionalConcept: true,
    verifiedMembers: false,
  },
  {
    id: 'circle-mobility',
    title: '30s Temple-Tap Posture Break',
    activityType: 'Fun Activity',
    glassesFeature: 'Hands-free open-ear audio pacer',
    prompt: 'Stand tall, roll your shoulders back five times, and log a quick mobility break.',
    isFictionalConcept: true,
    verifiedMembers: false,
  },
  {
    id: 'circle-snack',
    title: 'Mindful Hydration & Whole-Food Note',
    activityType: 'Meaningful Solution',
    glassesFeature: 'Audio pause before meals',
    prompt: 'Pause for a glass of water before eating and note one whole food you enjoyed today.',
    isFictionalConcept: true,
    verifiedMembers: false,
  },
  {
    id: 'circle-gratitude',
    title: 'Walk-and-Call Gratitude Nudge',
    activityType: 'Meaningful Solution',
    glassesFeature: 'Open-ear mic check-in (zero passive bystander recording)',
    prompt: 'Send a short voice note or call one friend or family member on your walk.',
    isFictionalConcept: true,
    verifiedMembers: false,
  },
];

export const COMMUNITY_CONCEPT_DISCLAIMER =
  'Fictional concept demo only — no verified members, live events, invitations, accounts, purchase verification, sharing, or network transmission.';

export function buildLocalCommunityCheckIn({ mode = 'personal', text = '', prefix = '' } = {}) {
  const raw = String(text || '').trim();
  if (!raw || /^Local concept idea:\s*$/i.test(raw)) {
    return { ok: false, error: 'Please enter a short local note or activity idea before saving.' };
  }
  const cleanPrefix = String(prefix || '').trim();
  const fullText = (cleanPrefix ? `${cleanPrefix} ${raw}` : raw).slice(0, 180);
  const isConcept = mode === 'owners-circle-concept';
  return {
    ok: true,
    note: {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: fullText,
      mode: isConcept ? 'owners-circle-concept' : 'personal-local',
      transmitted: false,
      verifiedMembers: false,
      isFictionalConcept: isConcept,
      provenance: 'user-entered-offline-only',
      timestamp: new Date().toISOString(),
    },
  };
}

// ---------- 11. SUPPLEMENT / PROTEIN-SHAKE USER-REPORTED LOG (NO DOSING ADVICE / NO CONTAINER INFERENCE) ----------

export const SUPPLEMENT_TIMINGS = ['Morning', 'Pre-workout', 'Post-workout', 'With meal', 'Evening', 'Other'];

export function buildSupplementEntry({
  productName = '',
  amount = '',
  timing = 'Post-workout',
  labelProteinG = '',
  labelNote = '',
} = {}) {
  const name = String(productName || '').trim().slice(0, 100);
  const amt = String(amount || '').trim().slice(0, 80);
  const tm = SUPPLEMENT_TIMINGS.includes(timing) ? timing : 'Other';
  const prot = parseNonNegOrNull(labelProteinG);
  const note = String(labelNote || '').trim().slice(0, 120);

  if (!name) return { ok: false, error: 'Enter a supplement or protein-shake product name.' };
  if (!amt) return { ok: false, error: 'Enter the amount you actually consumed (viewing a container does not prove intake).' };

  return {
    ok: true,
    entry: {
      id: `supp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productName: name,
      amount: amt,
      timing: tm,
      labelProteinG: prot,
      labelNote: note,
      provenance: PROVENANCE.USER_ENTERED,
      dosingAdvice: 'none',
      containerDisclaimer: 'User-reported consumption only; viewing a container does not prove how much was consumed. No dosing advice or invented nutrient values.',
      timestamp: new Date().toISOString(),
    },
  };
}

// ---------- 12. SUBJECTIVE STRESS CHECK-IN (NO VOICE/CAMERA/WATCH INFERENCE) ----------

export const STRESS_AUDIO_OPTIONS = [
  { id: 'none', label: 'Silent (no audio)', kind: 'none' },
  { id: 'local-calm', label: 'Local voice: 1-sentence calm cue', kind: 'local-tts', cue: 'Take one slow breath, drop your shoulders, and pause for a moment.' },
  { id: 'prerecorded-aditi', label: 'Prerecorded Aditi eye-break (Sarvam MP3)', kind: 'prerecorded-aditi' },
  { id: 'prerecorded-fola', label: 'Prerecorded Fola screen-break (Google AI Studio WAV)', kind: 'prerecorded-fola' },
];

export function buildStressCheckInEntry({ level, note = '', audioId = 'none' } = {}) {
  const lvl = Math.round(Number(level));
  if (!Number.isFinite(lvl) || lvl < 1 || lvl > 5) {
    return { ok: false, error: 'Choose a subjective stress level from 1 (Calm) to 5 (High).' };
  }
  const labels = { 1: 'Calm', 2: 'Mild', 3: 'Moderate', 4: 'Elevated', 5: 'High' };
  const validAudio = STRESS_AUDIO_OPTIONS.some((a) => a.id === audioId) ? audioId : 'none';
  return {
    ok: true,
    entry: {
      id: `str-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      level: lvl,
      levelLabel: labels[lvl],
      note: String(note || '').trim().slice(0, 160),
      audioId: validAudio,
      provenance: 'user-entered-subjective',
      inferenceDisclaimer: 'Self-reported only: never inferred from voice tone, camera, or Apple Watch vitals.',
      timestamp: new Date().toISOString(),
    },
  };
}

// ---------- 13. OPTIONAL USER-ENTERED OIL TYPE/AMOUNT IN MEAL REVIEW (USED != CONSUMED) ----------

export const OIL_TYPES = [
  'unspecified',
  'Mustard oil',
  'Groundnut / Peanut oil',
  'Olive oil',
  'Ghee',
  'Coconut oil',
  'Sunflower / Vegetable oil',
  'Other',
];

export function buildMealOilNote({ oilType = 'unspecified', oilAmount = '', oilBasis = 'used-in-cooking' } = {}) {
  const type = OIL_TYPES.includes(oilType) ? oilType : 'unspecified';
  const amount = String(oilAmount || '').trim().slice(0, 60);
  const basis = oilBasis === 'estimated-consumed' ? 'estimated-consumed' : 'used-in-cooking';

  if (type === 'unspecified' && !amount) {
    return {
      skipped: true,
      summary: 'Oil: unknown / skipped (never inferred from photos).',
      provenance: PROVENANCE.UNKNOWN,
      oilDisclaimer: 'Oil used in cooking differs from oil consumed; unknown when skipped.',
    };
  }

  const basisLabel =
    basis === 'used-in-cooking'
      ? 'used in cooking (actual consumed amount unknown)'
      : 'user-estimated consumed (not measured)';
  const parts = [];
  if (type !== 'unspecified') parts.push(type);
  if (amount) parts.push(amount);

  return {
    skipped: false,
    oilType: type,
    oilAmount: amount || null,
    oilBasis: basis,
    summary: `Oil (${basisLabel}): ${parts.join(', ')}`,
    provenance: PROVENANCE.USER_ENTERED,
    inferredFromPhoto: false,
    oilDisclaimer: 'Distinguishes oil used in cooking from oil consumed; never inferred from photos or converted to calories.',
  };
}

// ---------- 14. OPTIONAL USER-SET, SELF-REPORTED EATING & SLEEP WINDOWS (NO FASTING PRESCRIPTION) ----------

export function buildEatingWindowEntry({ firstMealTime = '', lastMealTime = '', note = '' } = {}) {
  const firstRaw = String(firstMealTime || '').trim();
  const lastRaw = String(lastMealTime || '').trim();
  if (!firstRaw && !lastRaw) {
    return {
      ok: true,
      skipped: true,
      entry: {
        firstMealTime: null,
        lastMealTime: null,
        eatingSpanHours: null,
        provenance: PROVENANCE.UNKNOWN,
        circadianDisclaimer: 'Skipped / unknown. Self-reported only — never prescribes fasting or claims measured circadian rhythm/adherence.',
      },
    };
  }
  const firstMin = firstRaw ? parseHHMM(firstRaw) : null;
  const lastMin = lastRaw ? parseHHMM(lastRaw) : null;
  if ((firstRaw && firstMin === null) || (lastRaw && lastMin === null)) {
    return { ok: false, error: 'Enter valid times (HH:MM) or leave blank to skip.' };
  }
  let spanHours = null;
  if (firstMin !== null && lastMin !== null) {
    let diff = lastMin - firstMin;
    if (diff < 0) diff += 24 * 60;
    spanHours = Math.round((diff / 60) * 10) / 10;
  }
  return {
    ok: true,
    skipped: false,
    entry: {
      id: `eat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      firstMealTime: firstRaw || null,
      lastMealTime: lastRaw || null,
      eatingSpanHours: spanHours,
      note: String(note || '').trim().slice(0, 120),
      provenance: PROVENANCE.USER_ENTERED,
      prescribedFasting: false,
      measuredCircadian: false,
      circadianDisclaimer: 'Self-reported personal window only — does not prescribe fasting or claim measured circadian rhythm or adherence.',
      timestamp: new Date().toISOString(),
    },
  };
}



