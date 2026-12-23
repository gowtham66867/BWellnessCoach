/**
 * Glasses-Native Six-Pillar Audio Rituals & Simulated Temple-Tap Engine.
 *
 * Designed around B by Lenskart's actual hardware brief:
 * - Camera, microphones, and open-ear speakers ONLY.
 * - NO display (the phone UI is an explicit stand-in).
 * - NO physiological sensors (no HR/HRV/SpO2/sleep-stage sensing).
 * - NO air-quality or water-quality sensors (never claims air/water safety).
 *
 * Pure module: deterministic recommendations, phase pacing, and completion logs
 * with honest provenance (`app-timer` or `user-entered`) and $0.00 cloud cost.
 */

import { PROVENANCE } from './memory.mjs';

export const SIX_PILLAR_RITUALS = [
  {
    id: 'environment',
    pillarId: 'environment',
    name: 'Environment',
    icon: '👓',
    tagline: '20-20-20 Optical Reset',
    glassesAngle: 'Open-ear blink & distance cue — signature eyewear habit',
    durationSec: 20,
    provenance: PROVENANCE.APP_TIMER,
    canAutoLogOnFinish: true,
    hardwareBoundary: 'Timer only: glasses cannot verify eye focus or measure air/water safety.',
    openTab: 'pillars',
    focusSelector: '#env-reading',
    phases: [
      { atSec: 0, label: 'Look 20 ft away', cue: 'Look about 20 feet away and let your eyes soften.' },
      { atSec: 10, label: 'Blink slowly', cue: 'Blink slowly three times. Check a dated AQI or water source if unsure.' },
    ],
    completionSummary: 'Completed 20-sec glasses optical break timer (app-timer; eye focus and air/water safety unverified).',
  },
  {
    id: 'stress',
    pillarId: 'stress',
    name: 'Stress',
    icon: '🫧',
    tagline: '4-4-4 Open-Ear Breath',
    glassesAngle: 'Eyes-free audio breathing pacer through open-ear speakers',
    durationSec: 36,
    provenance: PROVENANCE.APP_TIMER,
    canAutoLogOnFinish: true,
    hardwareBoundary: 'Non-diagnostic timer: glasses do not measure HRV, cortisol, or stress.',
    openTab: 'pillars',
    focusSelector: '#destress-options',
    phases: [
      { atSec: 0, label: 'Cycle 1 · Inhale 4s', cue: 'Breathe in gently for four seconds.' },
      { atSec: 4, label: 'Cycle 1 · Hold 4s', cue: 'Hold softly.' },
      { atSec: 8, label: 'Cycle 1 · Exhale 4s', cue: 'Exhale slowly.' },
      { atSec: 12, label: 'Cycle 2 · Inhale 4s', cue: 'Inhale calmly.' },
      { atSec: 16, label: 'Cycle 2 · Hold 4s', cue: 'Hold softly.' },
      { atSec: 20, label: 'Cycle 2 · Exhale 4s', cue: 'Let your shoulders drop as you exhale.' },
      { atSec: 24, label: 'Cycle 3 · Inhale 4s', cue: 'Final inhale.' },
      { atSec: 28, label: 'Cycle 3 · Hold 4s', cue: 'Hold gently.' },
      { atSec: 32, label: 'Cycle 3 · Exhale 4s', cue: 'Long, easy exhale.' },
    ],
    completionSummary: 'Completed 36-sec 4-4-4 open-ear breathing pacer (app-timer; no physiological sensing).',
  },
  {
    id: 'exercise',
    pillarId: 'exercise',
    name: 'Exercise',
    icon: '🏃',
    tagline: '30s Desk Mobility Cue',
    glassesAngle: 'Hands-free posture & stretch audio cue without looking at a phone',
    durationSec: 30,
    provenance: PROVENANCE.APP_TIMER,
    canAutoLogOnFinish: true,
    hardwareBoundary: 'Timer only: glasses do not track steps, calories, or heart rate.',
    openTab: 'pillars',
    focusSelector: '#stretch-query-input',
    phases: [
      { atSec: 0, label: 'Shoulder rolls', cue: 'Roll your shoulders back slowly five times.' },
      { atSec: 10, label: 'Tall posture', cue: 'Stand tall, lengthen your neck, and relax your jaw.' },
      { atSec: 20, label: 'Gentle calf raises', cue: 'Do a few slow calf raises or a short walk around the room.' },
    ],
    completionSummary: 'Completed 30-sec hands-free desk mobility timer (app-timer; no step or HR sensor).',
  },
  {
    id: 'food',
    pillarId: 'food',
    name: 'Food',
    icon: '🥗',
    tagline: 'Mindful Bite & Water',
    glassesAngle: 'Audio pause before meals; confirm rough portions locally',
    durationSec: 15,
    provenance: PROVENANCE.USER_ENTERED,
    canAutoLogOnFinish: true,
    hardwareBoundary: 'User-confirmed only: no calorie estimation, allergy assumptions, or live food OCR.',
    openTab: 'pillars',
    focusSelector: '#meal-items-input',
    phases: [
      { atSec: 0, label: 'Hydrate & pause', cue: 'Take a sip of water and pause before your next bite.' },
      { atSec: 8, label: 'Log if you wish', cue: 'When ready, log rough foods in Meal Check-In — nothing is guessed.' },
    ],
    completionSummary: 'Completed 15-sec mindful meal & water pause (user-confirmed; no nutrients estimated).',
  },
  {
    id: 'belonging',
    pillarId: 'belonging',
    name: 'Belongingness',
    icon: '🤝',
    tagline: 'Walk-and-Call Nudge',
    glassesAngle: 'Hands-free reminder to call a friend — zero passive bystander recording',
    durationSec: 10,
    provenance: PROVENANCE.USER_ENTERED,
    canAutoLogOnFinish: true,
    hardwareBoundary: 'Offline local nudge only: no social graph, call tracking, or passive recording.',
    openTab: 'pillars',
    focusSelector: '#community-input',
    phases: [
      { atSec: 0, label: 'Pick one person', cue: 'Think of one friend or family member you could call or message today.' },
      { atSec: 5, label: 'Optional reach-out', cue: 'A two-minute voice check-in counts. No calls are tracked automatically.' },
    ],
    completionSummary: 'Acknowledged local belongingness reach-out nudge (user-confirmed; no call or bystander tracking).',
  },
  {
    id: 'sleep',
    pillarId: 'sleep',
    name: 'Sleep',
    icon: '🌙',
    tagline: 'Glasses-Off Wind-Down',
    glassesAngle: 'Evening audio cue to set glasses on the nightstand and dim screens',
    durationSec: 20,
    provenance: PROVENANCE.USER_ENTERED,
    canAutoLogOnFinish: true,
    hardwareBoundary: 'Self-reported duration only: no sleep-stage sensing; never wear glasses overnight.',
    openTab: 'pillars',
    focusSelector: '#pillar-check-select',
    phases: [
      { atSec: 0, label: 'Dim & unwind', cue: 'Dim bright screens and give yourself quiet time before bed.' },
      { atSec: 10, label: 'Glasses off for sleep', cue: 'Place your glasses safely on the nightstand — never sleep wearing them.' },
    ],
    completionSummary: 'Completed 20-sec evening wind-down cue (user-confirmed; no sleep-stage sensing).',
  },
];

const RITUAL_BY_ID = Object.fromEntries(SIX_PILLAR_RITUALS.map((r) => [r.id, r]));

// Time-of-day ordering to make the glasses feel context-aware without needing external sensors.
function getTimePriority(hour) {
  const h = Number.isFinite(hour) ? ((Math.floor(hour) % 24) + 24) % 24 : 12;
  if (h >= 5 && h < 11) {
    return { window: 'morning', order: ['sleep', 'exercise', 'food', 'environment', 'stress', 'belonging'] };
  }
  if (h >= 11 && h < 15) {
    return { window: 'midday', order: ['environment', 'food', 'exercise', 'stress', 'belonging', 'sleep'] };
  }
  if (h >= 15 && h < 19) {
    return { window: 'afternoon', order: ['stress', 'environment', 'exercise', 'belonging', 'food', 'sleep'] };
  }
  return { window: 'evening', order: ['belonging', 'sleep', 'stress', 'environment', 'food', 'exercise'] };
}

export function getRitualById(id) {
  return RITUAL_BY_ID[id] || null;
}

/**
 * Checks whether a pillar has a real local entry in the MemoryStore snapshot.
 * Never fabricates entries.
 */
export function isPillarRecorded(ritualId, snapshot = {}) {
  const snap = snapshot || {};
  return snap[ritualId]?.status === 'recorded';
}

/**
 * Computes the honest 6-pillar rhythm summary and picks the best next glasses ritual
 * for the current local hour and unlogged pillars.
 */
export function recommendGlassesRitual({ snapshot = {}, hour = 12 } = {}) {
  const { window, order } = getTimePriority(hour);
  const statuses = SIX_PILLAR_RITUALS.map((r) => ({
    id: r.id,
    recorded: isPillarRecorded(r.id, snapshot),
  }));
  const recordedCount = statuses.filter((s) => s.recorded).length;
  const unloggedIds = order.filter((id) => !isPillarRecorded(id, snapshot));
  const chosenId = unloggedIds[0] || order[0];
  const ritual = RITUAL_BY_ID[chosenId];

  const reason = unloggedIds.length > 0
    ? `Suggested for ${window} (${recordedCount}/6 pillars have local entries; ${ritual.name} has no local entry yet).`
    : `All 6 pillars have local entries — ${ritual.tagline} fits your ${window} rhythm.`;

  return {
    window,
    recordedCount,
    total: SIX_PILLAR_RITUALS.length,
    ritual,
    reason,
    provenance: 'local-context-rule',
  };
}

/**
 * Returns the active phase for a given elapsed second in a guided ritual.
 */
export function getRitualPhaseAtSecond(ritualId, elapsedSec) {
  const ritual = getRitualById(ritualId);
  if (!ritual) return null;
  const sec = Math.max(0, Math.min(ritual.durationSec, Math.floor(Number(elapsedSec) || 0)));
  let active = ritual.phases[0];
  for (const phase of ritual.phases) {
    if (sec >= phase.atSec) active = phase;
  }
  return {
    ...active,
    elapsedSec: sec,
    remainingSec: Math.max(0, ritual.durationSec - sec),
    progress: ritual.durationSec > 0 ? Math.min(1, sec / ritual.durationSec) : 1,
  };
}

/**
 * Simulated B glasses temple-tap gesture router (explicitly labeled as a phone stand-in).
 * - 'single-tap': Start the context-recommended 6-pillar ritual
 * - 'double-tap': Start the signature 20-20-20 optical eye break
 * - 'long-press': Read the local daily brief aloud (or stop active audio)
 */
export function handleTempleGesture(gesture, { snapshot = {}, hour = 12 } = {}) {
  if (gesture === 'single-tap') {
    const rec = recommendGlassesRitual({ snapshot, hour });
    return {
      ok: true,
      gesture,
      action: 'start-ritual',
      ritualId: rec.ritual.id,
      provenance: 'simulated-glasses-gesture',
      announcement: `Temple single-tap stand-in: starting ${rec.ritual.name} — ${rec.ritual.tagline}.`,
    };
  }
  if (gesture === 'double-tap') {
    return {
      ok: true,
      gesture,
      action: 'start-eye-break',
      ritualId: 'environment',
      provenance: 'simulated-glasses-gesture',
      announcement: 'Temple double-tap stand-in: starting 20-second optical eye break.',
    };
  }
  if (gesture === 'long-press') {
    return {
      ok: true,
      gesture,
      action: 'speak-brief',
      ritualId: null,
      provenance: 'simulated-glasses-gesture',
      announcement: 'Temple long-press stand-in: reading local daily brief.',
    };
  }
  return {
    ok: false,
    gesture: String(gesture || ''),
    action: 'unknown',
    ritualId: null,
    provenance: 'simulated-glasses-gesture',
    announcement: 'Unsupported temple gesture.',
  };
}

/**
 * Builds the local entry payload when a user completes a ritual (never called on cancel).
 */
export function buildRitualCompletionEntry(ritualId, { elapsedSec } = {}) {
  const ritual = getRitualById(ritualId);
  if (!ritual) return null;
  // Log only the time that really ran. Under half the ritual is not logged at all.
  const seconds = Number.isFinite(elapsedSec) ? Math.min(ritual.durationSec, elapsedSec) : ritual.durationSec;
  if (seconds < ritual.durationSec / 2) return null;
  const early = seconds < ritual.durationSec;
  return {
    pillar: ritual.pillarId,
    summary: early ? `${ritual.name} ritual ended early after ${seconds} of ${ritual.durationSec} sec.` : ritual.completionSummary,
    value: seconds,
    unit: 'sec',
    provenance: ritual.provenance,
    localOnly: true,
    costUsd: 0,
  };
}
