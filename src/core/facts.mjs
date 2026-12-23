/**
 * Long-term fact memory. Facts are the user's own sentences, kept on the phone.
 * Recall quotes a stored sentence or says it was never told; it never guesses.
 */
import { detectPillar } from './intent.mjs';

const STOP = new Set(
  ('a an the is are was were am be been do does did have has had what whats when where who whom which why how tell me you your i my mine our we us it its ' +
    'of on in at to for with from and or that this there please remember say said told about know called named name names again now today ' +
    'mera meri mere mujhe maine main hum hamara ka ki ke ko se hai hain hoon tha thi the kya kab kahan kaun kaise naam bata batao bataiye yaad ' +
    'मेरा मेरी मेरे मुझे मैंने मैं का की के को से है हैं था थी क्या कब कहां कहाँ कौन नाम बताओ बताइए याद में').split(' ')
);

const stem = (w) => {
  if (/[^a-z0-9]/.test(w) || w.length < 4) return w;
  if (w === 'color' || w === 'colors') return 'colour';
  if (w === 'favorite') return 'favourite';
  return w.replace(/(?:ies)$/, 'y').replace(/(?:ing|ed)$/, '').replace(/s$/, '');
};

export function factTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/what['’]s|who['’]s|where['’]s|when['’]s/g, ' ')
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);
}

const TIME_PLACE = /^(?:on|at|in|by|near|next|this|tomorrow|today|tonight|mon|tue|wed|thu|fri|sat|sun|january|february|march|april|may|june|july|august|september|october|november|december|\d)/i;
// These subjects belong to the wellness log, not to fact memory ("my sleep was bad").
const LOG_PILLARS = new Set(['sleep', 'food', 'exercise', 'stress', 'health', 'focus', 'environment']);

/** @returns {null | { text: string, subject: string[], rel: 'name'|'when-where'|'is'|'note' }} */
export function parseFact(raw) {
  const text = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!text || /\?\s*$/.test(text)) return null;

  const note = text.match(/^(?:please\s+)?(?:remember|note|yaad\s+rakh(?:na|o|iye)?)\s*(?:that|ki|:|,)?\s+(.{3,240})$/i);
  if (note) {
    const inner = parseFact(note[1]);
    return inner || { text: note[1], subject: factTokens(note[1]), rel: 'note' };
  }
  let m = text.match(/^(?:my|our)\s+(.{2,60}?)(?:['’]s\s+name\s+is|\s+(?:is\s+(?:called|named)|(?:name\s+)?is|are|was|were))\s+(.{1,160})$/i);
  if (m) {
    if (LOG_PILLARS.has(detectPillar(m[1]))) return null;
    const isName = /(?:\bname\s+is|\bcalled|\bnamed)\s/i.test(text);
    return { text, subject: factTokens(m[1]), rel: isName ? 'name' : TIME_PLACE.test(m[2]) ? 'when-where' : 'is' };
  }
  if (/^i\s+(?:like|love|hate|dislike|prefer|live|work|study|parked|kept|left|put|own|moved)\b/i.test(text)) {
    return { text, subject: factTokens(text), rel: /^i\s+(?:live|work|study|parked|kept|left|put|moved)\b/i.test(text) ? 'when-where' : 'is' };
  }
  if (/^i\s+have\s+(?:an?|my|two|three|\d+)\s/i.test(text) && !LOG_PILLARS.has(detectPillar(text))) {
    return { text, subject: factTokens(text), rel: 'is' };
  }
  m = text.match(/^(?:mera|meri|mere|hamara|hamari)\s+(.{2,60}?)\s+(?:(?:ka|ki|ke)\s+naam\s+)?(\S.{0,80}?)\s+(?:hai|hain)[.!]?$/i);
  if (m && !/\b(?:kya|kaun|kab|kahan|kitn\w)\b/i.test(text) && !LOG_PILLARS.has(detectPillar(m[1]))) {
    return { text, subject: factTokens(m[1]), rel: /\bnaam\b/i.test(text) ? 'name' : 'is' };
  }
  if (/^मेर[ाीे]\s.+\sहै(?:ं)?[।.]?$/.test(text) && !/क्या|कब|कहां|कहाँ|कौन|कितन/.test(text) && !LOG_PILLARS.has(detectPillar(text))) {
    const head = text.split(/\s+/).slice(1, 3).join(' ');
    return { text, subject: factTokens(head), rel: /नाम/.test(text) ? 'name' : 'is' };
  }
  return null;
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export class FactMemory {
  constructor(memoryStore) {
    this.memory = memoryStore;
  }

  get all() {
    if (!Array.isArray(this.memory.state.facts)) this.memory.state.facts = [];
    return this.memory.state.facts;
  }

  add({ text, subject, rel }, extra = {}) {
    // A changed name, time or place replaces the old one, so recall is never stale.
    const replaced = this.all.filter((f) => rel !== 'is' && rel !== 'note' && f.rel === rel && sameSet(f.subject, subject));
    this.memory.state.facts = this.all.filter((f) => !replaced.includes(f) && f.text.toLowerCase() !== text.toLowerCase());
    const fact = { id: `fact-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text, subject, rel, timestamp: new Date().toISOString(), ...extra };
    this.memory.state.facts.unshift(fact);
    this.memory._persist();
    return { fact, replaced: replaced.length };
  }

  /** Every key word in the question must appear in the fact, or it does not count. */
  recall(question) {
    const q = [...new Set(factTokens(question))];
    if (!q.length) return null;
    const wantsName = /\bnames?\b|\bcalled\b|\bnaam\b|नाम/i.test(question);
    const wantsWhen = /^\s*(?:when|where|kab|kahan)\b|कब|कहां|कहाँ|\bwhat (?:time|day)\b/i.test(question);
    const need = q.filter((t) => !(wantsWhen && (t === 'time' || t === 'day')));
    const hits = this.all.filter((f) => {
      if (f.secret) return false;
      const t = factTokens(f.text);
      if (!need.length || !need.every((x) => t.includes(x))) return false;
      if (wantsName && f.rel !== 'name') return false;
      if (wantsWhen && !(f.rel === 'when-where' || f.rel === 'note')) return false;
      return true;
    });
    return hits[0] || null;
  }

  forget(text) {
    const q = factTokens(text.replace(/\bforget\b|\bdelete\b|\bbhool\s+ja\w*/gi, ' '));
    if (!q.length) return 0;
    const before = this.all.length;
    this.memory.state.facts = this.all.filter((f) => !q.every((x) => factTokens(f.text).includes(x)));
    this.memory._persist();
    return before - this.all.length;
  }

  clear() {
    const n = this.all.length;
    this.memory.state.facts = [];
    this.memory._persist();
    return n;
  }
}
