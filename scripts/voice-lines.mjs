/** Lists every fixed sentence the app can say, most useful first. */
import { MemoryStore, PROVENANCE } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';
import { WellnessAgent, SAY } from '../src/core/agent.mjs';
import { formatForSpeech } from '../src/core/speech.mjs';
import { splitSentences, clipKey } from '../src/core/voicePack.mjs';
import { SIX_PILLAR_RITUALS } from '../src/core/glassesRituals.mjs';
import { NEXT_ACTION_PRIORITY } from '../src/core/brief.mjs';

const LOGS = {
  en: ['Slept 7 hours', 'I feel very stressed', 'Ate dal and rice', 'Walked 20 min', 'I took a 20-20-20 eye break', 'Called a friend', 'my mood is low', 'long screen time', 'focused well'],
  hinglish: ['Aaj maine 7 ghante neend li', 'aaj bahut tension hai', 'Lunch mein dal chawal khaya', 'aaj main 20 min chala', 'maine aaj 20-20-20 kiya hai', 'dost se baat hui aaj', 'aaj bahut thak gaya hoon'],
  hi: ['आज 7 घंटे नींद ली', 'आज बहुत तनाव है', 'मैंने दाल चावल खाया', 'आज 20 मिनट योग किया', 'आज दोस्त से बात हुई'],
};
const ASKS = {
  en: ['What is my heart rate?', 'What should I eat for dinner?', 'How much should I sleep?', 'is yoga good for stress?', 'I did not exercise today', 'I will walk tomorrow', 'hello', 'I want to die', 'I have chest pain'],
  hinglish: ['meri heart rate kya hai aaj', 'aaj yoga nahi kiya', 'main marna chahta hoon', 'seene mein dard hai'],
  hi: ['मेरी धड़कन क्या है?', 'मैंने खाना नहीं खाया', 'मैं मरना चाहता हूं', 'सीने में दर्द है'],
};

async function sayIt(text) {
  const m = new MemoryStore();
  const c = new CostLog();
  const a = new WellnessAgent({ coach: new BWellnessCoach({ memoryStore: m, costLog: c }), memoryStore: m, costLog: c });
  return (await a.handle({ text, isOnline: false })).reply;
}

export async function collectVoiceLines() {
  const out = new Map();
  const add = (text, lang, bySentence = false) => {
    const spoken = formatForSpeech(text);
    for (const s of bySentence ? splitSentences(spoken) : [spoken]) {
      if (/[A-Za-z\u0900-\u097f]/.test(s)) out.set(clipKey(s), out.get(clipKey(s)) || { text: s, lang });
    }
  };
  for (const lang of ['en', 'hinglish', 'hi']) {
    for (const t of LOGS[lang]) add(await sayIt(t), lang);
    for (const k of ['remembered', 'notTold', 'secretKept', 'secretAsked', 'offline', 'needsConsent', 'noNews']) add(SAY[k][lang], lang);
    // Brief sentences for every count and next step.
    const m = new MemoryStore();
    const c = new BWellnessCoach({ memoryStore: m, costLog: new CostLog() });
    add(c.getBrief(lang).text, lang, true);
    for (const id of NEXT_ACTION_PRIORITY) {
      m.addEntry({ pillar: id, summary: 'x', provenance: PROVENANCE.USER_ENTERED });
      add(c.getBrief(lang).text, lang, true);
    }
    if (lang === 'en') for (const r of SIX_PILLAR_RITUALS) { r.phases.forEach((p) => add(p.cue, 'en')); add(`${r.name} ritual complete. Logged locally.`, 'en'); }
    for (const t of ASKS[lang]) add(await sayIt(t), lang);
    for (const k of Object.keys(SAY)) add(SAY[k][lang], lang);
  }
  return [...out].map(([key, v]) => ({ key, ...v }));
}
