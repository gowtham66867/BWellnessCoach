/**
 * Local intent rules: which pillar a message is about, and whether it reports
 * something that happened (log it), asks a question, says it did NOT happen,
 * or describes a plan (never logged as done).
 */

const STRONG = [
  ['sleep', /\b(?:slept|napped|neend|soya|soyi|soye)\b|नींद|सोया|सोई/i],
  ['environment', /\b20[\s-]20[\s-]20\b|\beye[\s-]?break\b|\baa?nkh\w*\s+ka\s+break\b|\b(?:aqi|air quality|pollution|pollut\w*|pradushan)\b|प्रदूषण/i],
  ['focus', /\b(?:focus(?:ed)?|pomodoro|dhyan)\b|ध्यान/i],
  ['belonging', /\b(?:call(?:ed)?|met|meet|talk(?:ed)?|spoke|chat(?:ted)?|visited|hung out|caught up|texted)\b[^.!?]{0,24}\b(?:friends?|mom|mum|mummy|mother|dad|papa|father|family|parents?|brother|sister|cousin|colleague|neighbou?r|wife|husband|partner|son|daughter|grand\w+)\b/i],
  ['belonging', /\bmet\s+(?:up\s+with\s+)?\w+\s+(?:for|at)\b/i],
  ['belonging', /\b(?:dost|doston|maa|mummy|mom|papa|bhai|behen|parivar|ghar\s?walon)\s+(?:se|ko)\b|(?:दोस्त|परिवार|मां|माँ|पापा)\S*\s+(?:से|को)/i],
  ['exercise', /\b(?:walked|walking|running|ran|jogged|exercised|worked out|stretched|swam|cycled|trained|chala|chali|dauda|kasrat)\b|व्यायाम|कसरत|चला|दौड़/i],
  ['stress', /\b(?:feel(?:ing)?\s+(?:so\s+|very\s+|really\s+)?(?:low|sad|down|upset)|udaas|stress(?:ed|ful)?|anxious|anxiety|overwhelmed|tense|tension|tanaav|breath(?:e|ed|ing|s)?|meditat\w*|saa?ns)\b|तनाव|चिंता|सांस|साँस/i],
  ['food', /\b(?:ate|eaten|eating|drank|khaya|khayi|khaye|piya)\b|खाया|खाई|पिया/i],
];
const WEAK = [
  ['sleep', /\b(?:sleep|sleeping|nap|bedtime)\b/i],
  ['food', /\b(?:eat|had|meal|food|lunch|dinner|breakfast|snack|poha|roti|dal|chawal|chai|coffee|idli|dosa|khana|nashta|water|paani)\b(?!\s+(?:a|an|the)\s+(?:walk|run|call|chat|nap|workout))|खाना|नाश्ता|पानी/i],
  ['exercise', /\b(?:walk|run|jog|workout|exercis\w*|gym|yoga|stretch\w*|swim|cycling|cricket|badminton|football|chalna)\b|योग/i],
  ['screen', /\b(?:screen|eyes?|blink|glare|laptop|phone|aa?nkh\w*|chashma)\b|आंख|आँख|स्क्रीन/i],
  ['belonging', /\b(?:lonely|loneliness|friends?|family|dost|parivar)\b|दोस्त|परिवार/i],
  ['health', /\b(?:health|doctor|symptoms?|mood|energy|weight|medicines?|pain|ache|aching|not feeling (?:good|well)|unwell|thak|tired|exhausted|headache|fever|sehat|tabiyat|thaka\w*|thakan)\b|सेहत|तबीयत|थका/i],
];

const NEGATED =
  /\b(?:did\s+not|didn'?t|have\s+not|haven'?t|has\s+not|hasn'?t|could\s+not|couldn'?t|never|nahi+n?|skipped(?!\s+rope)|missed\s+(?:my\s+)?(?:workout|gym|walk|run|yoga|lunch|dinner|breakfast|meal)|no\s+(?:exercise|workout|gym|walk|yoga|breakfast|lunch|dinner|food|meals?))\b|नहीं/i;
const PLANNED =
  /\b(?:i'?ll|i\s+will|(?:plan(?:ning)?|want|wanna|need|have|hope|trying|supposed)\s+to|going\s+to\s+(?!bed\b)|gonna|should(?!\s+have)|tomorrow|karunga|karungi|karna\s+hai|jaunga|jaungi)\b|करूंगा|करूंगी|करना\s*है/i;
const QUESTION_START =
  /^(?:please\s+|so\s+|and\s+|hey\s+)?(?:what|how|when|why|which|where|who|is|are|am|can|could|should|would|will|(?:do|does|did|have|has)\s+(?:i|you|we|it|my)|kya|kaise|kab|kyun|kitn[aei]|tell\s+me\s+(?:about|how|what)|suggest|recommend)\b/i;
const QUESTION_ANY = /\?|\b(?:kitn[aei]|kaise|kyun|kya)\b|(?:क्या|कैसे|कितन[ाेी]|कब|क्यों)/i;

function earliest(text, table) {
  let best = null;
  for (const [pillar, re] of table) {
    const m = re.exec(text);
    if (m && (!best || m.index < best.index)) best = { pillar, index: m.index };
  }
  return best?.pillar ?? null;
}

export function detectPillar(text) {
  return earliest(text, STRONG) || earliest(text, WEAK);
}

/**
 * @returns {{ pillar: string|null, kind: 'log'|'question'|'recall'|'not-done'|'planned'|'none' }}
 */
export function classifyIntent(rawText) {
  const text = String(rawText || '').replace(/[’‘]/g, "'").trim();
  const pillar = detectPillar(text);
  if (!pillar) return { pillar: null, kind: 'none' };

  const askedToLog = /^(?:please\s+|can\s+you\s+|could\s+you\s+)?(?:log|save|record|note|add)\b/i.test(text);
  if (!askedToLog && (QUESTION_START.test(text) || QUESTION_ANY.test(text))) {
    const recall =
      /\b(?:did|have)\s+i\b|\b(?:last|previous|earlier)\b|\bmaine\b|मैंने/i.test(text) && !/\bshould\b/i.test(text);
    return { pillar, kind: recall ? 'recall' : 'question' };
  }

  // Judge each clause alone: "walked 20 min, did not eat lunch" still logs the walk.
  const clauses = text.split(/[,.;!।]+\s*|\s+(?:but|lekin|par|however)\s+|\s+(?:लेकिन|पर)\s+/i).filter(Boolean);
  // "Didn't sleep well" and "not stressed" are real notes, so they are kept.
  const keepsNegation = (p) => p === 'sleep' || p === 'stress' || p === 'health' || p === 'environment';
  let sawNegated = null;
  let sawPlanned = null;
  for (const clause of clauses) {
    const p = detectPillar(clause);
    if (!p) continue;
    if (!askedToLog && p !== 'stress' && p !== 'health' && PLANNED.test(clause)) { sawPlanned ||= p; continue; }
    if (NEGATED.test(clause) && !keepsNegation(p)) { sawNegated ||= p; continue; }
    return { pillar: p, kind: 'log' };
  }
  if (sawNegated) return { pillar: sawNegated, kind: 'not-done' };
  if (sawPlanned) return { pillar: sawPlanned, kind: 'planned' };
  return { pillar, kind: 'log' };
}

/** Read a number only with a unit the user actually wrote. */
export function extractAmount(text, pillar) {
  const t = String(text || '').replace(/\b20[\s-]20[\s-]20\b/g, ' ');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b|ghante|ghanta|घंट[ेा]|minutes?|mins?|m\b|minat|मिनट|kms?\b|kilomet\w+|किमी)/i);
  if (m) {
    const u = m[2].toLowerCase();
    const unit = /^(?:h|gh|घ)/.test(u) ? 'hours' : /^(?:k|कि)/.test(u) ? 'km' : 'min';
    return { value: Number(m[1]), unit };
  }
  // "woke up at 9" is a clock time, not an amount.
  const bare = t.replace(/\b(?:at|by|till|until|around)\s+\d+(?::\d+)?/gi, ' ').match(/\d+(?:\.\d+)?/);
  if (!bare) return { value: null, unit: null };
  return { value: Number(bare[0]), unit: pillar === 'sleep' ? 'hours' : null };
}

const NOT_NAMES = new Set(
  ('tired exhausted sleepy sleeping stressed anxious sad happy fine good okay ok great well sick ill hungry thirsty bored ' +
    'lonely angry busy ready back here home done late early sorry sure not very so really feeling eating drinking walking ' +
    'running working going trying having vegetarian vegan diabetic pregnant new old a an the in at on from doing better worse ' +
    'thaka thaki nahi hai kya').split(' ')
);

/** Returns a name only when the user clearly introduces themselves. */
export function extractName(text) {
  const t = String(text || '').trim();
  const explicit = t.match(/(?:\bmy name is|\bmera naam|मेरा नाम)\s+([A-Za-z\u0900-\u097F]{2,24})/i);
  if (explicit) return NOT_NAMES.has(explicit[1].toLowerCase()) ? null : explicit[1];
  // "I'm Kabir" counts only as the whole message and only when capitalised.
  const short = t.match(/^(?:hi|hello|hey|namaste)?[\s,!]*(?:I am|I'm|I’m|i am|i'm)\s+([A-Z][a-z]{1,23})[.!]?$/);
  return short && !NOT_NAMES.has(short[1].toLowerCase()) ? short[1] : null;
}
