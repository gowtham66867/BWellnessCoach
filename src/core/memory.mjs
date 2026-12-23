/**
  * On-device-first Memory Store for wellness check-ins.
 *
 * Enforces explicit provenance on every entry and never fabricates
 * physiological sensor readings. B by Lenskart glasses provide camera,
 * microphones, and speakers — not heart rate, SpO2, ECG, or sleep-stage sensors.
 */

export const PILLARS = [
  { id: 'focus', label: 'Focus & Breath', icon: '🎯' },
  { id: 'food', label: 'Food & Fuel', icon: '🥗' },
  { id: 'exercise', label: 'Exercise', icon: '🏃' },
  { id: 'health', label: 'Health Notes', icon: '🩺' },
  { id: 'sleep', label: 'Sleep', icon: '🌙' },
  { id: 'screen', label: 'Screen & Eyes', icon: '👓' },
  { id: 'stress', label: 'Stress', icon: '💬' },
  { id: 'belonging', label: 'Belongingness', icon: '🤝' },
  { id: 'environment', label: 'Environment', icon: '🌿' },
];

export const PROVENANCE = {
  USER_ENTERED: 'user-entered',
  VOICE_LOGGED: 'voice-logged',
  CAMERA_OCR_STUB: 'camera-ocr-stub',
  APP_TIMER: 'app-timer', // App knows a timer finished; it cannot verify the user's behaviour
  UNAVAILABLE_HARDWARE: 'unavailable-hardware',
  UNKNOWN: 'unknown',
};

/**
 * Hardware capabilities honestly modeled after B by Lenskart brief:
 * camera, microphones, speakers — NO physiological sensors.
 */
export const HARDWARE_CAPABILITIES = {
  camera: { available: true, standIn: 'Phone camera (glasses stand-in; OCR is simulated stub)' },
  microphone: { available: true, standIn: 'Phone microphone (glasses stand-in)' },
  speaker: { available: true, standIn: 'Phone speaker (glasses stand-in)' },
  heartRateSensor: { available: false, reason: 'Not present on B glasses (no optical PPG sensor)' },
  spo2Sensor: { available: false, reason: 'Not present on B glasses' },
  bloodPressureSensor: { available: false, reason: 'Not present on B glasses' },
  glucoseSensor: { available: false, reason: 'Not present on B glasses' },
  sleepStageSensor: { available: false, reason: 'Not present on B glasses (no EEG/wrist accelerometer)' },
  osScreenTimeApi: { available: false, reason: 'Unavailable from glasses/browser sandbox' },
};

export function createInitialState() {
  return {
    profile: {
      name: '',
      preferredLang: 'en',
      isFictionalDemo: false,
      provenance: PROVENANCE.UNKNOWN,
    },
    entries: [], // { id, pillar, summary, value, unit, provenance, timestamp, synced, isDemo, localOnly }
    conversation: [], // { id, role, text, lang, route, timestamp, provenance }
    pendingSyncQueue: [], // { id, type, entryId, queuedAt, status }
    nutritionLogs: [], // { id, proteinG, vitaminsCount, mineralsCount, omega3Mg, note, provenance, timestamp }
    nutritionTargets: { proteinG: null, vitaminsCount: null, mineralsCount: null, omega3Mg: null },
    environmentLogs: [], // { id, kind, reading, sourceName, observedDate, provenance, safetyClaim, timestamp }
    facts: [], // { id, text, subject, rel, timestamp, secret? } things the user told the agent
    eyeTrial: null, // Eye Detective: one 14-day blink test (see eyeDetective.mjs)
    realEyeTrial: null, // the user's own test, kept safe while sample data is shown
    family: [], // { name, last: { year, month } | null, askedOn } for Family Eye Check
    communityNotes: [], // { id, text, provenance, isPlaceholderArea, timestamp }
    settings: {
      cloudConsent: false, // Privacy-first default: stay on-device unless opted in
      voiceOutputEnabled: true,
    },
  };
}

/**
 * Optional fictional demo dataset — clearly tagged as fictional demo data.
 */
export function createFictionalDemoEntries(now = Date.now()) {
  return [
    {
      id: 'demo-1',
      pillar: 'sleep',
      summary: 'Slept ~7 hours, woke up rested (fictional demo)',
      value: 7,
      unit: 'hours',
      provenance: PROVENANCE.USER_ENTERED,
      timestamp: new Date(now - 3600_000 * 5).toISOString(),
      synced: true,
      isDemo: true,
      localOnly: false,
    },
    {
      id: 'demo-2',
      pillar: 'food',
      summary: 'Poha with peanuts & lemon tea (fictional demo)',
      value: 1,
      unit: 'meal',
      provenance: PROVENANCE.VOICE_LOGGED,
      timestamp: new Date(now - 3600_000 * 3).toISOString(),
      synced: true,
      isDemo: true,
      localOnly: false,
    },
    {
      id: 'demo-3',
      pillar: 'focus',
      summary: '25 min deep focus block (fictional demo)',
      value: 25,
      unit: 'min',
      provenance: PROVENANCE.VOICE_LOGGED,
      timestamp: new Date(now - 3600_000 * 2).toISOString(),
      synced: true,
      isDemo: true,
      localOnly: false,
    },
    {
      id: 'demo-4',
      pillar: 'screen',
      summary: 'Took 20-20-20 eye break after laptop sprint (fictional demo)',
      value: 1,
      unit: 'break',
      provenance: PROVENANCE.USER_ENTERED,
      timestamp: new Date(now - 3600_000).toISOString(),
      synced: true,
      isDemo: true,
      localOnly: false,
    },
  ];
}

export class MemoryStore {
  constructor(storageAdapter = null, storageKey = 'b_wellness_coach_v1') {
    this.storage = storageAdapter;
    this.storageKey = storageKey;
    this.state = this._load();
  }

  _load() {
    if (this.storage && typeof this.storage.getItem === 'function') {
      try {
        const raw = this.storage.getItem(this.storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          return { ...createInitialState(), ...parsed };
        }
      } catch {
        // Fallback to clean state if storage is corrupted
      }
    }
    return createInitialState();
  }

  _persist() {
    if (this.storage && typeof this.storage.setItem === 'function') {
      try {
        this.storage.setItem(this.storageKey, JSON.stringify(this.state));
      } catch {
        // Ignore storage quota errors in restricted modes
      }
    }
  }

  setProfile({ name, preferredLang, isFictionalDemo = false }) {
    if (typeof name === 'string') {
      this.state.profile.name = name.trim();
      this.state.profile.provenance = name.trim()
        ? PROVENANCE.USER_ENTERED
        : PROVENANCE.UNKNOWN;
    }
    if (preferredLang) {
      this.state.profile.preferredLang = preferredLang;
    }
    this.state.profile.isFictionalDemo = Boolean(isFictionalDemo);
    this._persist();
  }

  setCloudConsent(enabled) {
    this.state.settings.cloudConsent = Boolean(enabled);
    this._persist();
  }

  setVoiceOutputEnabled(enabled) {
    this.state.settings.voiceOutputEnabled = Boolean(enabled);
    this._persist();
  }

  loadFictionalDemo() {
    this.state.profile = {
      name: 'Aarav (Demo)',
      preferredLang: 'hinglish',
      isFictionalDemo: true,
      provenance: PROVENANCE.USER_ENTERED,
    };
    const existingNonDemo = this.state.entries.filter((e) => !e.isDemo);
    this.state.entries = [...createFictionalDemoEntries(), ...existingNonDemo];
    this._persist();
  }

  clearAll() {
    this.state = createInitialState();
    this._persist();
  }

  deleteEntry(entryId) {
    const before = this.state.entries.length;
    this.state.entries = this.state.entries.filter((e) => e.id !== entryId);
    this.state.pendingSyncQueue = this.state.pendingSyncQueue.filter(
      (q) => q.entryId !== entryId
    );
    this._persist();
    return this.state.entries.length < before;
  }

  addEntry({
    pillar,
    summary,
    value = null,
    unit = null,
    provenance,
    isOnline = false,
    isDemo = false,
    localOnly = false,
  }) {
    if (!PILLARS.some((p) => p.id === pillar)) {
      throw new Error(`Unknown wellness pillar: ${pillar}`);
    }
    if (!Object.values(PROVENANCE).includes(provenance)) {
      throw new Error(`Invalid provenance: ${provenance}`);
    }
    const entry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      pillar,
      summary,
      value,
      unit,
      provenance,
      timestamp: new Date().toISOString(),
      synced: localOnly ? false : Boolean(isOnline && this.state.settings.cloudConsent),
      isDemo: Boolean(isDemo),
      localOnly: Boolean(localOnly),
    };
    this.state.entries.unshift(entry);

    if (!entry.synced && !entry.localOnly) {
      this.state.pendingSyncQueue.push({
        id: `sync-${entry.id}`,
        type: 'wellness_entry',
        entryId: entry.id,
        queuedAt: entry.timestamp,
        status: 'pending-local',
      });
    }

    this._persist();
    return entry;
  }

  addMessage({ role, text, lang = 'en', route = 'on-device', provenance = PROVENANCE.USER_ENTERED }) {
    const msg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role,
      text,
      lang,
      route,
      provenance,
      timestamp: new Date().toISOString(),
    };
    this.state.conversation.push(msg);
    if (this.state.conversation.length > 100) {
      this.state.conversation = this.state.conversation.slice(-100);
    }
    this._persist();
    return msg;
  }

  /**
   * Reconcile pending local items when connectivity returns AND cloud consent is on.
   * Note: In this vertical slice, sync is a simulated local reconciliation marker;
   * no external server is contacted. Private local-only entries are never queued.
   */
  flushSyncQueue({ isOnline }) {
    if (!isOnline || !this.state.settings.cloudConsent) {
      return { flushed: 0, remaining: this.state.pendingSyncQueue.length, simulated: true };
    }
    const flushedIds = new Set();
    for (const item of this.state.pendingSyncQueue) {
      flushedIds.add(item.entryId);
    }
    for (const entry of this.state.entries) {
      if (flushedIds.has(entry.id) && !entry.localOnly) {
        entry.synced = true;
      }
    }
    const count = this.state.pendingSyncQueue.length;
    this.state.pendingSyncQueue = [];
    this._persist();
    return { flushed: count, remaining: 0, simulated: true };
  }

  /** Only entries from the user's current local calendar day. History is kept. */
  getTodaySnapshot(now = new Date()) {
    const day = new Date(now).toDateString();
    return this.getPillarSnapshot((e) => new Date(e.timestamp).toDateString() === day);
  }

  getPillarSnapshot(include = () => true) {
    const snapshot = {};
    for (const p of PILLARS) {
      const items = this.state.entries.filter((e) => e.pillar === p.id && include(e));
      if (items.length === 0) {
        snapshot[p.id] = {
          pillar: p.id,
          label: p.label,
          icon: p.icon,
          status: 'unknown',
          latest: null,
          count: 0,
          provenance: PROVENANCE.UNKNOWN,
        };
      } else {
        snapshot[p.id] = {
          pillar: p.id,
          label: p.label,
          icon: p.icon,
          status: 'recorded',
          latest: items[0],
          count: items.length,
          provenance: items[0].provenance,
        };
      }
    }
    return snapshot;
  }

  exportSnapshot() {
    return {
      exportedAt: new Date().toISOString(),
      note: 'Local-only on-device export from B Wellness Coach (Track 01).',
      profile: this.state.profile,
      entries: this.state.entries,
      facts: this.state.facts,
      nutritionLogs: this.state.nutritionLogs,
      nutritionTargets: this.state.nutritionTargets,
      environmentLogs: this.state.environmentLogs,
      communityNotes: this.state.communityNotes,
      eyeTrial: this.state.eyeTrial,
      realEyeTrial: this.state.realEyeTrial,
      family: this.state.family,
      lastEyeTest: this.state.settings.lastEyeTest || null,
      pendingSyncCount: this.state.pendingSyncQueue.length,
    };
  }

  addNutritionLog({ proteinG = null, vitaminsCount = null, mineralsCount = null, omega3Mg = null, note = '' }) {
    const rec = {
      id: `nutr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      proteinG,
      vitaminsCount,
      mineralsCount,
      omega3Mg,
      note: String(note || '').trim(),
      provenance: PROVENANCE.USER_ENTERED,
      timestamp: new Date().toISOString(),
    };
    this.state.nutritionLogs.unshift(rec);
    this._persist();
    return rec;
  }

  setNutritionTargets({ proteinG = null, vitaminsCount = null, mineralsCount = null, omega3Mg = null }) {
    this.state.nutritionTargets = { proteinG, vitaminsCount, mineralsCount, omega3Mg };
    this._persist();
    return this.state.nutritionTargets;
  }

  addEnvironmentLog(envEntry) {
    this.state.environmentLogs.unshift(envEntry);
    this._persist();
    return envEntry;
  }

  addCommunityNote(text) {
    const rec = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: String(text || '').trim(),
      provenance: PROVENANCE.USER_ENTERED,
      isPlaceholderArea: true,
      timestamp: new Date().toISOString(),
    };
    this.state.communityNotes.unshift(rec);
    this._persist();
    return rec;
  }
}
