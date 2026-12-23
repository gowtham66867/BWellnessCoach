/**
 * Voice pack: fixed lines recorded once by Sarvam Bulbul (or Google Gemini)
 * and bundled as audio. It works offline and sends nothing while the app runs.
 * A reply that contains anything personal is not in the pack, so the phone's
 * own voice reads it and private words never reach a cloud voice.
 */
export function splitSentences(text) {
  return String(text || '').split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean);
}

export function clipKey(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text).toLowerCase().replace(/\s+/g, ' ').trim()) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export class VoicePack {
  constructor({ fetchImpl = (...a) => globalThis.fetch(...a), base = './assets/voice/' } = {}) {
    this.fetchImpl = fetchImpl;
    this.base = base;
    this.manifest = null;
    this.loading = null;
  }

  load() {
    this.loading ||= this.fetchImpl(`${this.base}manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => { this.manifest = m && m.clips ? m : { clips: {} }; return this.manifest; })
      .catch(() => { this.loading = null; this.manifest = { clips: {} }; return this.manifest; });
    return this.loading;
  }

  get label() { return `${this.manifest?.provider || 'Recorded'} voice (bundled audio)`; }
  get size() { return Object.keys(this.manifest?.clips || {}).length; }
  get files() { return Object.values(this.manifest?.clips || {}).map((c) => `${this.base}${c.file}`); }

  /**
   * Clips for one or more replies, or null when any words are missing.
   * A whole reply recorded in one take sounds best, so it is tried first.
   */
  async find(texts) {
    const m = await this.load();
    const clips = [].concat(texts).filter(Boolean).flatMap((t) => {
      const whole = m.clips[clipKey(t)];
      return whole ? [whole] : splitSentences(t).map((s) => m.clips[clipKey(s)]);
    });
    return clips.length && clips.every(Boolean) ? clips.map((c) => `${this.base}${c.file}`) : null;
  }
}
