/**
 * Eye Detective: a 14-day personal test of one habit (guided blinking).
 *
 * Each pair of days has one "blink" day and one "skip" day in shuffled order,
 * so a good or bad week affects both sides equally. The user gives one score a
 * day (0 = eyes feel fine, 10 = very dry or tired). At the end the app compares
 * the two kinds of day and says what it saw. It never names an eye condition.
 *
 * Blink routine: 15 close-squeeze-open cycles, up to three times a day, the
 * best-performing routine in Wolffsohn et al. 2025 (pubmed 40467388).
 */
import { eyeTestStatus } from './eyeTest.mjs';

export const TRIAL_DAYS = 14;
export const MIN_DAYS_PER_SIDE = 4; // fewer than this is "too early to tell"
export const MIN_DIFFERENCE = 1; // points out of 10
export const MAX_CHANCE = 0.1; // share of random shuffles that would look this good
export const HIGH_SCORE = 5; // still uncomfortable, so an eye test is worth it
export const BLINK = Object.freeze({ cycles: 15, cycleSec: 4, leadInSec: 6, perDay: 3 });
export const blinkSeconds = BLINK.cycles * BLINK.cycleSec;

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNumber = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const one = (n) => String(Math.round(n * 10) / 10);

/** One blink day and one skip day in every pair, order shuffled. */
export function makeSchedule(random = Math.random) {
  return Array.from({ length: TRIAL_DAYS / 2 }, () => (random() < 0.5 ? ['blink', 'skip'] : ['skip', 'blink'])).flat();
}

export function createTrial({ now = new Date(), random = Math.random } = {}) {
  return { startedOn: dayKey(now), schedule: makeSchedule(random), scores: {}, sessions: {}, screenHours: null, isSample: false };
}

/** Made-up results for demos, always labelled as sample data. */
export function createSampleTrial(kind, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - TRIAL_DAYS);
  let pair = 0;
  const t = createTrial({ now: start, random: () => [0.2, 0.7, 0.3, 0.8, 0.6, 0.1, 0.9][pair++ % 7] });
  const values = kind === 'helped' ? { blink: [4, 3, 3, 4, 2, 3, 3], skip: [6, 7, 5, 6, 7, 6, 5] } : { blink: [6, 7, 6, 5, 7, 6, 7], skip: [7, 6, 6, 7, 6, 7, 6] };
  const used = { blink: 0, skip: 0 };
  t.schedule.forEach((type, i) => { t.scores[i] = values[type][used[type]++]; if (type === 'blink') t.sessions[i] = BLINK.perDay; });
  const test = new Date(now.getFullYear(), now.getMonth() - (kind === 'helped' ? 5 : 19), 1);
  return { ...t, isSample: true, screenHours: 9, sampleEyeTest: { year: test.getFullYear(), month: test.getMonth() } };
}

/** Share of all possible day shuffles with a gap at least this large (exact, one-sided). */
export function chanceOf(blink, skip) {
  const all = [...blink, ...skip];
  const total = all.reduce((s, x) => s + x, 0);
  const target = blink.reduce((s, x) => s + x, 0);
  let hits = 0;
  let count = 0;
  const walk = (i, left, sum) => {
    if (left === 0) { count += 1; if (sum <= target + 1e-9) hits += 1; return; }
    if (all.length - i < left) return;
    walk(i + 1, left - 1, sum + all[i]);
    walk(i + 1, left, sum);
  };
  if (!blink.length || !skip.length || !Number.isFinite(total)) return 1;
  walk(0, blink.length, 0);
  return hits / count;
}

export function trialStatus(trial, now = new Date()) {
  if (!trial) return { state: 'none' };
  const index = Math.max(0, dayNumber(dayKey(now)) - dayNumber(trial.startedOn));
  const scored = Object.keys(trial.scores).length;
  const done = index >= TRIAL_DAYS || scored >= TRIAL_DAYS;
  return {
    state: done ? 'done' : 'running', index, day: Math.min(index + 1, TRIAL_DAYS), scored,
    today: done ? null : trial.schedule[index],
    todayScore: done ? null : trial.scores[index] ?? null,
    sessionsToday: done ? 0 : trial.sessions[index] || 0,
  };
}

export function saveScore(trial, score, now = new Date()) {
  const st = trialStatus(trial, now);
  if (st.state !== 'running' || !Number.isInteger(score) || score < 0 || score > 10) return false;
  trial.scores[st.index] = score;
  return true;
}

export function saveBlinkSession(trial, now = new Date()) {
  const st = trialStatus(trial, now);
  if (st.state !== 'running') return 0;
  trial.sessions[st.index] = (trial.sessions[st.index] || 0) + 1;
  return trial.sessions[st.index];
}

/** Compare only days that went to plan: blink days with a session, skip days without one. */
export function trialResult(trial, { lastEyeTest = null, now = new Date() } = {}) {
  const st = trialStatus(trial, now);
  if (st.state === 'none') return null;
  const side = { blink: [], skip: [] };
  trial.schedule.forEach((type, i) => {
    const score = trial.scores[i];
    if (score === undefined) return;
    if ((type === 'blink') === Boolean(trial.sessions[i])) side[type].push(score);
  });
  const enough = side.blink.length >= MIN_DAYS_PER_SIDE && side.skip.length >= MIN_DAYS_PER_SIDE;
  const base = { state: st.state, day: st.day, blinkDays: side.blink.length, skipDays: side.skip.length, isSample: trial.isSample };
  if (st.state !== 'done' || !enough) return { ...base, verdict: 'too-early' };
  const blinkMean = mean(side.blink);
  const skipMean = mean(side.skip);
  const chance = chanceOf(side.blink, side.skip);
  const helped = skipMean - blinkMean >= MIN_DIFFERENCE && chance <= MAX_CHANCE;
  const stillHigh = helped ? blinkMean >= HIGH_SCORE : mean([...side.blink, ...side.skip]) >= HIGH_SCORE;
  const test = eyeTestStatus(trial.isSample ? trial.sampleEyeTest : lastEyeTest, now);
  return { ...base, verdict: helped ? 'helped' : 'no-clear-difference', blinkMean, skipMean, chance, stillHigh, test, suggestEyeTest: stillHigh || Boolean(test.overdue) };
}

export function resultReply(r) {
  if (!r) return "There's no eye test running. Say: start Eye Detective.";
  const sample = r.isSample ? 'Sample data. ' : '';
  if (r.verdict === 'too-early') {
    return sample + (r.state === 'running'
      ? `It's too early to tell. This is day ${r.day} of ${TRIAL_DAYS}, and I won't guess before the end.`
      : `I can't tell. I need at least ${MIN_DAYS_PER_SIDE} blink days and ${MIN_DAYS_PER_SIDE} skip days with a score, and I have ${r.blinkDays} and ${r.skipDays}. You can start again.`);
  }
  const nums = `Your eyes averaged ${one(r.blinkMean)} out of 10 on blink days and ${one(r.skipMean)} on skip days, where 10 is very dry or tired.`;
  const finding = r.verdict === 'helped' ? 'Blinking seems to help you, so keep it.' : "Blinking didn't make a clear difference for you, so I'll stop suggesting it.";
  const last = r.test.known ? ` Your last eye test was in ${r.test.lastLabel}${r.test.overdue ? ', so a yearly test is overdue' : ''}.` : '';
  const next = r.stillHigh
    ? ` Your eyes still feel uncomfortable, so an eye test is worth it.${last} I've prepared a summary for the optometrist.`
    : r.test.overdue ? `${last} It's a good time to book one.` : r.verdict === 'helped' ? '' : " Your scores were low overall, so there's nothing you need to do now.";
  return `${sample}${finding} ${nums}${next}`;
}

/** Plain text the user can choose to show or share. No name is included. */
export function optometristSummary(trial, { lastEyeTest = null, now = new Date() } = {}) {
  const r = trialResult(trial, { lastEyeTest, now });
  if (!r || r.state !== 'done') return null;
  const blinkTotal = Object.values(trial.sessions).reduce((s, n) => s + n, 0);
  const test = eyeTestStatus(trial.isSample ? trial.sampleEyeTest : lastEyeTest, now);
  return [
    trial.isSample ? 'SAMPLE DATA, NOT A REAL PERSON' : null,
    'Eye comfort summary for an optometrist',
    `Period: ${TRIAL_DAYS} days from ${trial.startedOn}`,
    `Comfort scores given: ${Object.keys(trial.scores).length} of ${TRIAL_DAYS} days (0 = fine, 10 = very dry or tired)`,
    r.blinkMean === undefined ? 'Average: not enough days to compare' : `Average on blink days: ${one(r.blinkMean)} (${r.blinkDays} days). On skip days: ${one(r.skipMean)} (${r.skipDays} days)`,
    `Guided blink sessions finished: ${blinkTotal} (timed by the app, not checked)`,
    `Screen time on a usual day: ${trial.screenHours === null ? 'not given' : `about ${trial.screenHours} hours`}`,
    `Last eye test: ${test.known ? test.lastLabel : 'not given'}`,
    'Self-reported by the wearer. One person, not blinded. This is not a diagnosis.',
  ].filter(Boolean).join('\n');
}

// ---------- Family Eye Check ----------

export const ASK_AGAIN_DAYS = 14; // no nagging after a call
const RELATIONS = 'amma|mother|mom|mum|maa|mummy|father|dad|papa|appa|nanna|wife|husband|brother|sister|son|daughter|grandmother|grandfather|grandma|grandpa|nani|nana|dadi|dada|bhai|behen|didi|uncle|aunt|friend';
const RELATION = new RegExp(`\\b(${RELATIONS})\\b`, 'i');
const NOT_NAMES = /^(?:what|when|where|who|how|it|that|this|today|let|here|there|lenskart|everyone|everybody|yesterday|tomorrow|year|month)$/i;

/** Who the message is about, or null when it is about the user. */
export function familyMember(text) {
  const rel = text.match(RELATION);
  if (rel) return rel[1][0].toUpperCase() + rel[1].slice(1).toLowerCase();
  const named = text.match(/\b([A-Z][a-z]{1,20})(?:'s|’s|\s+(?:ka|ki))\s+(?:last\s+)?eyes?\b/);
  return named && !NOT_NAMES.test(named[1]) ? named[1] : null;
}

export function saveFamilyTest(list, name, date) {
  const found = list.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (found) { if (date) found.last = date; return found; }
  const person = { name, last: date || null, askedOn: null };
  list.push(person);
  return person;
}

/** Unknown first, then overdue, then due soon. */
export function familyDue(list, now = new Date()) {
  return list
    .map((p) => ({ ...p, status: eyeTestStatus(p.last, now) }))
    .filter((p) => !p.status.known || p.status.overdue || p.status.dueSoon)
    .filter((p) => !p.askedOn || dayNumber(dayKey(now)) - dayNumber(p.askedOn) >= ASK_AGAIN_DAYS)
    .sort((a, b) => Number(a.status.known) - Number(b.status.known) || (a.status.monthsLeft ?? 0) - (b.status.monthsLeft ?? 0));
}

export function familyLine(person, now = new Date()) {
  const st = eyeTestStatus(person.last, now);
  if (!st.known) return `${person.name}: last eye test not known`;
  return `${person.name}: last test ${st.lastLabel}, ${st.overdue ? 'overdue' : st.dueSoon ? 'due soon' : `next due ${st.dueLabel}`}`;
}

export function familyReply(list, now = new Date()) {
  if (!list.length) return "You haven't told me about anyone's eye test. Tell me, for example: Amma's last eye test was in March 2024.";
  const due = familyDue(list, now);
  if (!due.length) return list.every((p) => { const s = eyeTestStatus(p.last, now); return s.known && !s.overdue && !s.dueSoon; })
    ? 'Everyone you told me about is up to date with their yearly eye test.'
    : `You've asked everyone who is due. I'll remind you again in about ${ASK_AGAIN_DAYS} days.`;
  const p = due[0];
  const more = due.length > 1 ? ` I also have ${due.slice(1).map((x) => x.name).join(' and ')} on the list.` : '';
  return `${familyLine(p, now)}. Call ${p.name} today, and ask ${p.status.known ? 'if you can book an eye test together' : 'when their last eye test was'}.${more}`;
}

// ---------- What the user said ----------

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const toNumber = (s) => (/^\d+$/.test(s) ? Number(s) : WORDS.indexOf(s.toLowerCase()));
const NUM = `(\\d{1,3}|${WORDS.join('|')})`;

export function parseEyeScore(text, { trialRunning = false } = {}) {
  const t = text.replace(/[.!]+$/, '').trim();
  const m = t.match(new RegExp(`\\beyes?\\b.{0,30}?\\b${NUM}\\s*(?:out of|/)\\s*(?:10|ten)\\b`, 'i'))
    || t.match(new RegExp(`\\beyes?\\s*(?:comfort\\s*)?score\\s*(?:is|was|:|=|today is|today)?\\s*${NUM}\\b`, 'i'))
    || (trialRunning && t.match(new RegExp(`^${NUM}(?:\\s*(?:out of|/)\\s*(?:10|ten))?$`, 'i')));
  if (!m) return null;
  return { score: toNumber(m[1]) };
}

const TIRED = /\beyes?\b(?:\s+\w+){0,4}?\s+(?:tired|dry|sore|strained|heavy|itchy|gritty|burn(?:ing|s)?|hurt(?:ing|s)?|aching|ache|irritated)\b|\beye[\s-]?strain\b|\b(?:tired|dry|sore|strained)\s+eyes\b|\ba+nkh\w*\b.{0,20}\b(?:thak\w*|sookh\w*|sukh\w*|jal\w*|dard)\b|आ[ंँ]ख\S*.{0,20}(?:थक|सूख|जल|दर्द)/i;
const NEGATED = /\b(?:not|no longer|isn'?t|aren'?t|don'?t|never|nahi+n?|no)\b|नहीं/i;

/** @returns {null | { do: string, score?: number }} */
export function parseEyeCommand(text, { trialRunning = false, asking = false } = {}) {
  const t = text.trim();
  if (/\b(?:summary|report)\b.*\b(?:optometrist|optician|eye doctor)\b|\b(?:optometrist|optician|eye doctor)\b.*\b(?:summary|report)\b/i.test(t)) return { do: 'summary' };
  const about = /\beye detective\b|\b(?:eye|blink\w*)\s+(?:experiment|trial|challenge)\b/i.test(t);
  if (about && /\b(?:stop|cancel|end|quit)\b/i.test(t)) return { do: 'stop' };
  if (about && /\b(?:start|begin|run|try|shuru)\b/i.test(t)) return { do: 'start' };
  if (/\b(?:start|do|begin|guide)\b.*\bblink\w*\s*(?:session|break|exercises?|training|now)?\b/i.test(t) && !asking) return { do: 'blink' };
  const s = parseEyeScore(t, { trialRunning });
  if (s) return { do: 'score', ...s };
  if (about || /\bwhy (?:are|do|r) my eyes\b|\bis (?:the )?blinking (?:helping|working)\b|\b(?:is|are) (?:any of )?(?:this|these|it) (?:helping|working)\b.*\b(?:eyes?|me)\b|\bwhat did you find\b.*\beyes?\b/i.test(t)) return { do: 'result' };
  if (!asking && TIRED.test(t) && !NEGATED.test(t) && !familyMember(t) && !/\b(?:his|her|their|dog|cat)\b/i.test(t)) return { do: 'offer' };
  return null;
}
