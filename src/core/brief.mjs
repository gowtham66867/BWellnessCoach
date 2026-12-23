/**
 * Local "next best action" brief for the glasses HUD.
 *
 * Pure function over today's on-device pillar snapshot. It only suggests what the
 * user could do or log next; it never estimates or fabricates measurements, and
 * pillars without entries remain "unknown".
 */

import { PILLARS } from './memory.mjs';
import { pickLang } from './language.mjs';

export const EYE_BREAK_SECONDS = 20;

// Core six health pillars aligned with the Wellness Atlas themes and 6-Pillar Audio Rituals.
// Environment is first so the signature 20-20-20 eye-break stays the default eyewear CTA.
// Supporting legacy categories (focus, screen, health) are preserved in memory without remapping.
export const NEXT_ACTION_PRIORITY = ['environment', 'stress', 'food', 'exercise', 'sleep', 'belonging'];
const BRIEF_PILLARS = PILLARS.filter((p) => NEXT_ACTION_PRIORITY.includes(p.id));

const PILLAR_COPY = {
  environment: {
    actionType: 'eye-break',
    text: {
      en: 'Give your eyes a 20-second break — look about 20 feet away.',
      hi: 'आंखों को 20 सेकंड का ब्रेक दें — लगभग 20 फीट दूर देखें।',
      hinglish: 'Aankhon ko 20 second ka break dijiye — lagbhag 20 feet door dekhiye.',
    },
    example: 'I took a 20-20-20 eye break',
  },
  stress: {
    actionType: 'prompt-input',
    text: {
      en: 'Check in with a short stress or breathing note.',
      hi: 'तनाव या सांस लेने पर एक छोटा नोट जोड़ें।',
      hinglish: 'Stress ya breathing par ek chhota note add kijiye.',
    },
    example: 'Took 2 minutes to breathe and reset',
  },
  food: {
    actionType: 'prompt-input',
    text: {
      en: 'Tell me what you last ate.',
      hi: 'बताइए आपने आखिरी बार क्या खाया।',
      hinglish: 'Bataiye aapne last kya khaya.',
    },
    example: 'Lunch mein dal chawal khaya',
  },
  exercise: {
    actionType: 'prompt-input',
    text: {
      en: 'Tell me about any movement today.',
      hi: 'आज की किसी भी गतिविधि के बारे में बताइए।',
      hinglish: 'Aaj ki koi bhi movement bataiye.',
    },
    example: 'Walked 20 min after lunch',
  },
  sleep: {
    actionType: 'prompt-input',
    text: {
      en: 'Tell me roughly how you slept.',
      hi: 'बताइए आप लगभग कितना सोए।',
      hinglish: 'Bataiye aap lagbhag kitna soye.',
    },
    example: 'Slept about 7 hours',
  },
  belonging: {
    actionType: 'prompt-input',
    text: {
      en: 'Add a short note on connecting with someone today.',
      hi: 'आज किसी से जुड़ने या बातचीत पर एक छोटा नोट जोड़ें।',
      hinglish: 'Aaj kisi se connect hone ya baat karne par ek chhota note add kijiye.',
    },
    example: 'Called a friend during my evening walk',
  },
};

const ACTION_LABELS = {
  'eye-break': { en: 'Start 20-sec eye break', hi: '20 सेकंड आई ब्रेक शुरू करें', hinglish: '20-sec eye break shuru karein' },
  'prompt-input': { en: 'Tell the coach', hi: 'कोच को बताएं', hinglish: 'Coach ko bataiye' },
};

/**
 * @param {Record<string, {status: string}>} snapshot - from MemoryStore.getPillarSnapshot()
 * @param {{ lang?: 'en'|'hi'|'hinglish', name?: string }} [opts]
 */
export function buildDailyBrief(snapshot, { lang = 'en', name = '' } = {}) {
  const safeSnap = snapshot || {};
  const loggedIds = BRIEF_PILLARS.filter((p) => safeSnap[p.id]?.status === 'recorded').map((p) => p.id);
  const unknownIds = BRIEF_PILLARS.filter((p) => safeSnap[p.id]?.status !== 'recorded').map((p) => p.id);
  const allLogged = unknownIds.length === 0;

  const nextPillar = allLogged
    ? 'environment'
    : NEXT_ACTION_PRIORITY.find((id) => unknownIds.includes(id)) || 'environment';
  const copy = PILLAR_COPY[nextPillar];
  const actionType = allLogged ? 'eye-break' : copy.actionType;

  const cleanName = String(name || '').replace(/\s*\(Demo\)\s*/i, '').trim();
  const greet = cleanName
    ? pickLang(lang, { en: `${cleanName}, `, hi: `${cleanName}, `, hinglish: `${cleanName}, ` })
    : '';

  const progress = pickLang(lang, {
    en: `${loggedIds.length}/6 pillars have local entries today.`,
    hi: `आज 6 में से ${loggedIds.length} पिलर में लोकल एंट्री है।`,
    hinglish: `Aaj 6 mein se ${loggedIds.length} pillars mein local entry hai.`,
  });

  const nextText = allLogged
    ? pickLang(lang, {
        en: 'All six have entries — a 20-second eye break is a good next step.',
        hi: 'सभी छह में एंट्री है — अब 20 सेकंड का आई ब्रेक अच्छा रहेगा।',
        hinglish: 'Sabhi chhe mein entry hai — ab 20 second ka eye break accha rahega.',
      })
    : pickLang(lang, copy.text);

  return {
    loggedCount: loggedIds.length,
    total: BRIEF_PILLARS.length,
    loggedIds,
    unknownIds,
    nextPillar,
    actionType,
    actionLabel: pickLang(lang, ACTION_LABELS[actionType]),
    examplePrompt: copy.example,
    text: `${greet}${progress} ${nextText}`.trim(),
    lang,
  };
}
