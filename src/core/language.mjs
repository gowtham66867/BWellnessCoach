/**
 * Language detection and localization helpers for English, Hindi (Devanagari),
 * and Hinglish (Romanized Hindi + English code-switching).
 */

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const HINGLISH_MARKERS = new Set([
  'namaste', 'haan', 'nahi', 'nahin', 'kya', 'kaise', 'kaisa', 'kaisi',
  'mera', 'meri', 'mere', 'mujhe', 'main', 'mein', 'aaj', 'kal', 'abhi',
  'neend', 'soya', 'soyi', 'khana', 'khaya', 'khayi', 'paani', 'pani',
  'aankh', 'aankhein', 'aankhen', 'dhyan', 'focus', 'chalna', 'chala',
  'daud', 'kasrat', 'thak', 'thakan', 'subah', 'raat', 'din', 'ghante',
  'ghanta', 'minat', 'sehat', 'tabiyat', 'dil', 'dhadkan', 'batao',
  'bataiye', 'karo', 'karna', 'chahiye', 'kitna', 'kitni', 'bahut',
  'kam', 'zyada', 'jyada', 'theek', 'thik', 'accha', 'achha', 'bura',
  'roti', 'dal', 'chawal', 'chai', 'nashta', 'dophar', 'khush', 'tanaav',
  'screen', 'chashma', 'saans', 'shant', 'madad', 'yaad', 'rakhna',
  'maine', 'kiya', 'aur', 'liya', 'liye', 'band', 'kar', 'doon', 'hoon',
  'hai', 'hain', 'tha', 'thi', 'gaya', 'gayi', 'raha', 'rahi', 'kuch'
]);

/**
 * Detect primary language style: 'hi' (Devanagari), 'hinglish', or 'en'.
 * @param {string} text
 * @returns {'en' | 'hi' | 'hinglish'}
 */
export function detectLanguage(text) {
  if (!text || typeof text !== 'string') return 'en';
  const trimmed = text.trim();
  if (!trimmed) return 'en';

  if (DEVANAGARI_RE.test(trimmed)) {
    return 'hi';
  }

  const tokens = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let hinglishHits = 0;
  for (const tok of tokens) {
    if (HINGLISH_MARKERS.has(tok)) {
      hinglishHits += 1;
    }
  }

  if (hinglishHits >= 2 || (hinglishHits === 1 && tokens.length <= 4)) {
    return 'hinglish';
  }
  return 'en';
}

/**
 * Pick localized string from { en, hi, hinglish } dictionary.
 */
export function pickLang(lang, dict) {
  return dict[lang] || dict.en;
}

/**
 * Recommended BCP-47 speech recognition / TTS locale for the detected language.
 * Note: Browser/OS offline voice pack availability varies by device.
 */
export function speechLocaleFor(lang) {
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}
