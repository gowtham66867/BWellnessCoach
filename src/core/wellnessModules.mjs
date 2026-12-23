/**
 * Local-first modules for Nutrition (protein, vitamins, minerals, omega-3),
 * De-Stress options, Community/Belongingness (Wellness Atlas placeholder),
 * and Environment (Air & Water with dated-source-only logging).
 *
 * Strictly preserves hardware honesty: B glasses have no biometric, air,
 * or water sensors. Missing data is never conflated with 0, and neither
 * diet adequacy nor air/water safety is ever claimed from incomplete logs.
 */

import { inspectUntrustedText } from './privacy.mjs';
import { PROVENANCE } from './memory.mjs';

export const NUTRIENT_FIELDS = [
  { key: 'proteinG', label: 'Protein', unit: 'g' },
  { key: 'vitaminsCount', label: 'Vitamins', unit: 'items/servings' },
  { key: 'mineralsCount', label: 'Minerals', unit: 'items/servings' },
  { key: 'omega3Mg', label: 'Omega-3', unit: 'mg' },
];

/**
 * Parse an optional non-negative numeric input.
 * Empty string / null / undefined returns `null` (missing), NOT `0`.
 * Explicit `"0"` or `0` returns `0`.
 */
export function parseOptionalNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Compute daily totals for user-entered nutrition logs, explicitly distinguishing
 * missing (`null` -> no entries recorded) from `0` (explicitly logged as `0`).
 * Never claims a diet is adequate or prescribes supplements.
 */
export function computeNutritionSummary(logs = [], targets = {}) {
  const totals = {};
  const entryCounts = {};

  for (const { key } of NUTRIENT_FIELDS) {
    let sum = 0;
    let count = 0;
    for (const log of logs) {
      const val = log?.[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        sum += val;
        count += 1;
      }
    }
    entryCounts[key] = count;
    // Key distinction: null when 0 entries exist for this nutrient (missing != 0)
    totals[key] = count > 0 ? Number(sum.toFixed(2)) : null;
  }

  return {
    totals,
    entryCounts,
    targets: {
      proteinG: parseOptionalNumber(targets?.proteinG),
      vitaminsCount: parseOptionalNumber(targets?.vitaminsCount),
      mineralsCount: parseOptionalNumber(targets?.mineralsCount),
      omega3Mg: parseOptionalNumber(targets?.omega3Mg),
    },
    provenance: PROVENANCE.USER_ENTERED,
    adequacyNote:
      'Incomplete self-entered totals cannot determine whether a diet is adequate. No supplements are prescribed.',
  };
}

// ---------- Selectable De-Stress Options (Stress Theme) ----------

export const DESTRESS_OPTIONS = [
  {
    id: 'meditation',
    label: 'Meditation',
    icon: '🧘',
    pillar: 'focus',
    defaultMinutes: 5,
    cue: 'Sit comfortably, soften your gaze, and follow 5 minutes of slow nasal breathing.',
  },
  {
    id: 'reading',
    label: 'Reading a book',
    icon: '📖',
    pillar: 'focus',
    defaultMinutes: 15,
    cue: 'Step away from glowing feeds and read a physical book or calm long-form page.',
  },
  {
    id: 'walking',
    label: 'Walking',
    icon: '🚶',
    pillar: 'exercise',
    defaultMinutes: 15,
    cue: 'Take a relaxed 15-minute walk without rushing; no fitness sensor required.',
  },
  {
    id: 'humor',
    label: 'Watching humor',
    icon: '😄',
    pillar: 'health',
    defaultMinutes: 10,
    cue: 'Watch or listen to something lighthearted for 10 minutes to unwind.',
  },
];

// ---------- Community / Belongingness (Wellness Atlas Placeholder) ----------

export const COMMUNITY_PLACEHOLDER = Object.freeze({
  name: 'Wellness Atlas (Placeholder)',
  isPlaceholder: true,
  liveConnection: false,
  note:
    'Unverified offline placeholder (example name only) — no live community feed, account, integration, or external connection exists in this prototype.',
});

// ---------- Environment: Air & Water (Dated-Source-Only, Never Claimed Safe) ----------

/**
 * Validate and build a local environment entry for air or water.
 * Requires both a dated source name and a date; otherwise stays rejected/unknown.
 * Never classifies air or water as "safe".
 */
export function buildEnvironmentEntry({ kind, reading, sourceName, observedDate }) {
  if (kind !== 'air' && kind !== 'water') {
    return { ok: false, reason: 'invalid_kind', error: 'Choose Air or Water.' };
  }
  const cleanSource = inspectUntrustedText(String(sourceName || '').trim(), 'user');
  const cleanReading = inspectUntrustedText(String(reading || '').trim(), 'user');
  const cleanDate = String(observedDate || '').trim();

  if (cleanSource.blocked || cleanReading.blocked) {
    return { ok: false, reason: 'unsafe_text', error: 'Blocked unsafe instruction in environment input.' };
  }
  if (!cleanSource.sanitizedText || !cleanDate || !cleanReading.sanitizedText) {
    return {
      ok: false,
      reason: 'missing_dated_source',
      error:
        'Air/water status stays unknown without a reading, a reliable source name, and an observation date. B glasses cannot measure air or water.',
    };
  }

  return {
    ok: true,
    entry: {
      id: `env-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      reading: cleanReading.sanitizedText,
      sourceName: cleanSource.sanitizedText,
      observedDate: cleanDate,
      provenance: PROVENANCE.USER_ENTERED,
      safetyClaim: 'never-claimed-safe',
      disclaimer:
        'User-entered dated source note only — this app never certifies air or water as safe.',
      timestamp: new Date().toISOString(),
    },
  };
}
