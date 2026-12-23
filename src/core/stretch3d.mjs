/**
 * Phone-Companion 3D Stretch Guide, Natural-Language Routine Refinement,
 * and Local Shortlist / Comparison (Non-diagnostic, no camera required).
 *
 * B by Lenskart glasses have NO display and NO physiological sensors.
 * Any 3D figure renders strictly on the phone companion screen as a stand-in,
 * with a full text/voice-only fallback.
 */

export const STRETCH_ROUTINES = [
  {
    id: 'neck-shoulder-seated',
    title: 'Seated Neck & Shoulder Release',
    area: 'neck-shoulders',
    posture: 'seated',
    intensity: 'gentle',
    durationMin: 3,
    requiresFloor: false,
    summary: 'Slow chin tucks, ear-to-shoulder tilts, and shoulder rolls at a desk.',
    steps: [
      {
        title: 'Tall Seated Reset',
        pose: 'neutral-seated',
        durationSec: 20,
        cue: 'Sit tall with feet flat and let your shoulders drop away from your ears.',
      },
      {
        title: 'Right Ear Tilt',
        pose: 'neck-tilt-right',
        durationSec: 25,
        cue: 'Gently tilt your right ear toward your right shoulder; stop if you feel any pain.',
      },
      {
        title: 'Left Ear Tilt',
        pose: 'neck-tilt-left',
        durationSec: 25,
        cue: 'Slowly tilt your left ear toward your left shoulder and breathe evenly.',
      },
      {
        title: 'Shoulder Circles',
        pose: 'shoulder-shrug',
        durationSec: 30,
        cue: 'Roll both shoulders up, back, and down in slow circles.',
      },
    ],
  },
  {
    id: 'wrist-forearm-desk',
    title: 'Gentle Wrist & Forearm Ease',
    area: 'wrists-arms',
    posture: 'seated',
    intensity: 'gentle',
    durationMin: 2,
    requiresFloor: false,
    summary: 'Light wrist flex/extend and overhead reach for typing breaks.',
    steps: [
      {
        title: 'Arms Forward Reach',
        pose: 'arms-forward',
        durationSec: 20,
        cue: 'Extend arms comfortably in front of you and spread your fingers wide.',
      },
      {
        title: 'Overhead Gentle Reach',
        pose: 'arms-up',
        durationSec: 25,
        cue: 'Lift both arms overhead only as high as feels easy and relaxed.',
      },
      {
        title: 'Relaxed Shake-Out',
        pose: 'neutral-seated',
        durationSec: 20,
        cue: 'Lower your hands to your lap and gently shake out any tension.',
      },
    ],
  },
  {
    id: 'standing-spine-unwind',
    title: 'Standing Spine & Side Unwind',
    area: 'back-spine',
    posture: 'standing',
    intensity: 'moderate',
    durationMin: 5,
    requiresFloor: false,
    summary: 'Standing overhead reach and gentle side bends to counter long sitting.',
    steps: [
      {
        title: 'Grounded Stance',
        pose: 'neutral-standing',
        durationSec: 20,
        cue: 'Stand with feet hip-width apart and knees soft.',
      },
      {
        title: 'Right Side Reach',
        pose: 'side-bend-right',
        durationSec: 30,
        cue: 'Reach your left arm up and gently lean right without straining.',
      },
      {
        title: 'Left Side Reach',
        pose: 'side-bend-left',
        durationSec: 30,
        cue: 'Reach your right arm up and gently lean left with steady breathing.',
      },
      {
        title: 'Chest Opener',
        pose: 'arms-up',
        durationSec: 30,
        cue: 'Open your arms wide or overhead and take three slow breaths.',
      },
    ],
  },
  {
    id: 'floor-hip-back-unwind',
    title: 'Floor Hip & Lower-Back Unwind',
    area: 'hips-back',
    posture: 'floor',
    intensity: 'moderate',
    durationMin: 8,
    requiresFloor: true,
    summary: 'Mat-based gentle hip and lower-back mobility sequence.',
    steps: [
      {
        title: 'Seated Tall Breath',
        pose: 'neutral-seated',
        durationSec: 30,
        cue: 'Sit comfortably on a mat or folded blanket with an upright spine.',
      },
      {
        title: 'Overhead Reach',
        pose: 'arms-up',
        durationSec: 30,
        cue: 'Reach gently upward on an inhale, then lower on an exhale.',
      },
      {
        title: 'Side Lean',
        pose: 'side-bend-right',
        durationSec: 30,
        cue: 'Lean gently to each side, staying well within a comfortable range.',
      },
    ],
  },
];

/**
 * Parse natural-language routine refinement into visible interpreted preferences.
 * Transparently exposes every inferred filter so the user can verify or clear it.
 * @param {string} query
 */
export function parseRoutinePreferences(query) {
  const text = String(query || '').trim();
  const lower = text.toLowerCase();

  const prefs = {
    rawQuery: text,
    area: null, // 'neck-shoulders' | 'back-spine' | 'wrists-arms' | 'hips-back'
    posture: null, // 'seated' | 'standing' | 'floor'
    intensity: null, // 'gentle' | 'moderate'
    maxDurationMin: null,
    excludeFloor: false,
  };

  if (/\b(neck|shoulder|shoulders|gardan|kandha)\b/i.test(lower)) {
    prefs.area = 'neck-shoulders';
  } else if (/\b(wrist|hand|arm|forearm|typing|kalai)\b/i.test(lower)) {
    prefs.area = 'wrists-arms';
  } else if (/\b(hip|hips|kamar)\b/i.test(lower)) {
    prefs.area = 'hips-back';
  } else if (/\b(back|spine|posture|peeth)\b/i.test(lower)) {
    prefs.area = 'back-spine';
  }

  if (/\b(seated|chair|desk|sitting|baithe)\b/i.test(lower)) {
    prefs.posture = 'seated';
  } else if (/\b(stand|standing|khade)\b/i.test(lower)) {
    prefs.posture = 'standing';
  } else if (/\b(mat|floor)\b/i.test(lower) && !/\b(no\s+floor|without\s+floor|no\s+mat)\b/i.test(lower)) {
    prefs.posture = 'floor';
  }

  if (/\b(no\s+floor|without\s+floor|no\s+mat)\b/i.test(lower)) {
    prefs.excludeFloor = true;
  }

  if (/\b(gentle|easy|light|soft|mild|halka)\b/i.test(lower)) {
    prefs.intensity = 'gentle';
  } else if (/\b(moderate|medium|active)\b/i.test(lower)) {
    prefs.intensity = 'moderate';
  }

  const durMatch = lower.match(/(\d{1,2})\s*(?:min|mins|minute|minutes|m\b)/i);
  if (durMatch) {
    prefs.maxDurationMin = Number(durMatch[1]);
  }

  return prefs;
}

/**
 * Produce a ranked local shortlist of routines matching interpreted preferences.
 * @param {ReturnType<typeof parseRoutinePreferences>} prefs
 */
export function shortlistRoutines(prefs) {
  const scored = STRETCH_ROUTINES.filter((r) => {
    if (prefs.excludeFloor && r.requiresFloor) return false;
    if (prefs.maxDurationMin !== null && r.durationMin > prefs.maxDurationMin) return false;
    if (prefs.posture && r.posture !== prefs.posture) return false;
    return true;
  }).map((r) => {
    let score = 0;
    const reasons = [];
    if (prefs.area && r.area === prefs.area) {
      score += 3;
      reasons.push(`matches ${prefs.area}`);
    }
    if (prefs.intensity && r.intensity === prefs.intensity) {
      score += 2;
      reasons.push(`${prefs.intensity} intensity`);
    }
    if (prefs.posture && r.posture === prefs.posture) {
      score += 2;
      reasons.push(`${prefs.posture} posture`);
    }
    if (prefs.maxDurationMin !== null && r.durationMin <= prefs.maxDurationMin) {
      score += 1;
      reasons.push(`<= ${prefs.maxDurationMin} min`);
    }
    return {
      ...r,
      score,
      matchReasons: reasons.length > 0 ? reasons : ['general non-diagnostic mobility'],
    };
  });

  scored.sort((a, b) => b.score - a.score || a.durationMin - b.durationMin);
  return scored;
}

// ---------- Lightweight 3D Skeleton Model & Perspective Projection ----------

const BASE_JOINTS = {
  pelvis: [0, -0.35, 0],
  spine: [0, 0.1, 0],
  neck: [0, 0.45, 0],
  head: [0, 0.72, 0],
  shoulderL: [-0.28, 0.38, 0],
  elbowL: [-0.42, 0.08, 0.08],
  handL: [-0.42, -0.18, 0.18],
  shoulderR: [0.28, 0.38, 0],
  elbowR: [0.42, 0.08, 0.08],
  handR: [0.42, -0.18, 0.18],
  hipL: [-0.16, -0.38, 0],
  kneeL: [-0.18, -0.78, 0.12],
  hipR: [0.16, -0.38, 0],
  kneeR: [0.18, -0.78, 0.12],
};

const POSE_DELTAS = {
  'neutral-seated': {},
  'neutral-standing': {
    kneeL: [-0.18, -0.88, 0],
    kneeR: [0.18, -0.88, 0],
  },
  'neck-tilt-right': {
    head: [0.14, 0.68, 0],
  },
  'neck-tilt-left': {
    head: [-0.14, 0.68, 0],
  },
  'shoulder-shrug': {
    shoulderL: [-0.26, 0.48, 0.04],
    shoulderR: [0.26, 0.48, 0.04],
    elbowL: [-0.38, 0.18, 0.08],
    elbowR: [0.38, 0.18, 0.08],
  },
  'arms-forward': {
    elbowL: [-0.28, 0.34, 0.36],
    handL: [-0.26, 0.34, 0.68],
    elbowR: [0.28, 0.34, 0.36],
    handR: [0.26, 0.34, 0.68],
  },
  'arms-up': {
    elbowL: [-0.24, 0.66, 0.06],
    handL: [-0.18, 0.96, 0.08],
    elbowR: [0.24, 0.66, 0.06],
    handR: [0.18, 0.96, 0.08],
  },
  'side-bend-right': {
    spine: [0.08, 0.08, 0],
    neck: [0.2, 0.4, 0],
    head: [0.28, 0.64, 0],
    shoulderL: [-0.08, 0.44, 0],
    elbowL: [0.04, 0.72, 0.06],
    handL: [0.24, 0.88, 0.08],
    shoulderR: [0.42, 0.24, 0],
  },
  'side-bend-left': {
    spine: [-0.08, 0.08, 0],
    neck: [-0.2, 0.4, 0],
    head: [-0.28, 0.64, 0],
    shoulderR: [0.08, 0.44, 0],
    elbowR: [-0.04, 0.72, 0.06],
    handR: [-0.24, 0.88, 0.08],
    shoulderL: [-0.42, 0.24, 0],
  },
};

export const BONES = [
  ['pelvis', 'spine'],
  ['spine', 'neck'],
  ['neck', 'head'],
  ['neck', 'shoulderL'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'handL'],
  ['neck', 'shoulderR'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'handR'],
  ['pelvis', 'hipL'],
  ['hipL', 'kneeL'],
  ['pelvis', 'hipR'],
  ['hipR', 'kneeR'],
];

/**
 * Compute interpolated 3D joint positions for a given pose and animation phase [0..1].
 */
export function getPoseJoints3D(poseName, phase = 0) {
  const delta = POSE_DELTAS[poseName] || {};
  const wave = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
  const out = {};

  for (const [joint, base] of Object.entries(BASE_JOINTS)) {
    const target = delta[joint];
    if (!target) {
      out[joint] = [...base];
    } else {
      out[joint] = [
        base[0] + (target[0] - base[0]) * wave,
        base[1] + (target[1] - base[1]) * wave,
        base[2] + (target[2] - base[2]) * wave,
      ];
    }
  }
  return out;
}

/**
 * Project a 3D point [x, y, z] into 2D canvas coordinates { x, y, depth }
 * using yaw, pitch, and zoom.
 */
export function projectPoint3D([x, y, z], { yaw = 0.4, pitch = 0.12, zoom = 1.0, width = 280, height = 220 } = {}) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;

  const cameraDist = 3.2;
  const scale = (Math.min(width, height) * 0.45 * zoom) / Math.max(0.5, cameraDist - z2);

  return {
    x: width / 2 + x1 * scale,
    y: height / 2 - y2 * scale,
    depth: z2,
  };
}
