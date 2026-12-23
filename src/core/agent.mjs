/**
 * WellnessAgent: guard -> plan -> check permission -> act -> verify -> remember.
 *
 * The planner is deterministic (rules, no language model), so every decision is
 * repeatable, works offline and can be tested. Each turn returns a trace that
 * the UI shows to the user.
 */
import { classifyIntent, extractName } from './intent.mjs';
import { detectUrgentHelp } from './urgentHelp.mjs';
import { inspectUntrustedText, redactPII } from './privacy.mjs';
import { detectLanguage, pickLang } from './language.mjs';
import { FactMemory, factTokens, parseFact } from './facts.mjs';
import { getWeather, getAirQuality, lookUpTopic, uvBand } from './liveTools.mjs';
import { parseEyeTestDate, eyeTestStatus, eyeTestReply } from './eyeTest.mjs';
import {
  BLINK, TRIAL_DAYS, blinkSeconds, createTrial, familyLine, familyMember, familyReply, optometristSummary,
  parseEyeCommand, resultReply, saveFamilyTest, saveScore, trialResult, trialStatus,
} from './eyeDetective.mjs';
import { NEXT_ACTION_PRIORITY } from './brief.mjs';
import { PILLARS, PROVENANCE } from './memory.mjs';

/** Tool registry: what each tool may do and where it runs. */
export const TOOLS = Object.freeze({
  wellness_coach: { where: 'phone', effect: 'may save a wellness entry', permission: 'automatic' },
  remember_fact: { where: 'phone', effect: 'saves one fact', permission: 'automatic, because the user stated it' },
  recall_fact: { where: 'phone', effect: 'reads memory', permission: 'automatic' },
  list_facts: { where: 'phone', effect: 'reads memory', permission: 'automatic' },
  forget_fact: { where: 'phone', effect: 'deletes matching facts', permission: 'automatic for one topic' },
  forget_all: { where: 'phone', effect: 'deletes all facts', permission: 'asks the user to confirm' },
  week_plan: { where: 'phone', effect: 'reads memory', permission: 'automatic' },
  eye_test: { where: 'phone', effect: 'saves or reads the last eye-test month', permission: 'automatic, because the user stated it' },
  eye_detective: { where: 'phone', effect: 'runs a 14-day blink test and saves one score a day', permission: 'asks before starting' },
  family_eye_check: { where: 'phone', effect: "saves or reads a family member's last eye-test month", permission: 'automatic, because the user stated it' },
  weather: { where: 'internet', effect: 'sends a place name only', permission: 'needs Internet answers ON' },
  air_quality: { where: 'internet', effect: 'sends a place name only', permission: 'needs Internet answers ON' },
  look_up: { where: 'internet', effect: 'sends a topic only', permission: 'needs Internet answers ON' },
});

export const SAY = Object.freeze({
  remembered: { en: "Got it. I'll remember that on this phone.", hi: 'ठीक है। मैं इसे इस फ़ोन पर याद रखूंगा।', hinglish: 'Theek hai. Main ise is phone par yaad rakhunga.' },
  updated: { en: "Updated. I've replaced what you told me before.", hi: 'अपडेट कर दिया। पुरानी जानकारी बदल दी है।', hinglish: 'Update kar diya. Purani jaankari badal di hai.' },
  notTold: { en: "You haven't told me that, so I won't guess.", hi: 'आपने मुझे यह नहीं बताया, इसलिए मैं अंदाज़ा नहीं लगाऊंगा।', hinglish: 'Aapne mujhe yeh nahi bataya, isliye main guess nahi karunga.' },
  secretKept: { en: "That looks private, so I hid it. I didn't save the value, and it never left your phone.", hi: 'यह निजी लगता है, इसलिए मैंने इसे छिपा दिया। मैंने इसे सेव नहीं किया और यह आपके फ़ोन से बाहर नहीं गया।', hinglish: 'Yeh private lagta hai, isliye maine ise chhupa diya. Maine value save nahi ki aur yeh aapke phone se bahar nahi gaya.' },
  secretAsked: { en: 'You shared something like that, but I chose not to keep it. I never store PINs, passwords or card numbers.', hi: 'आपने ऐसा कुछ बताया था, पर मैंने उसे नहीं रखा। मैं PIN, पासवर्ड या कार्ड नंबर सेव नहीं करता।', hinglish: 'Aapne aisa kuch bataya tha, par maine use nahi rakha. Main PIN, password ya card number save nahi karta.' },
  needsConsent: { en: 'That needs the internet. Switch on Internet answers at the top, and I will send only the place or topic.', hi: 'इसके लिए इंटरनेट चाहिए। ऊपर Internet answers चालू करें, मैं सिर्फ़ जगह या विषय भेजूंगा।', hinglish: 'Iske liye internet chahiye. Upar Internet answers on karein, main sirf jagah ya topic bhejunga.' },
  offline: { en: "You're offline, so I can't look that up. Everything you've told me still works.", hi: 'आप ऑफ़लाइन हैं, इसलिए मैं यह नहीं देख सकता। आपकी बताई बातें अब भी काम करेंगी।', hinglish: 'Aap offline hain, isliye main yeh nahi dekh sakta. Aapki batayi baatein ab bhi kaam karengi.' },
  whichPlace: { en: 'Which city should I check?', hi: 'किस शहर के लिए देखूं?', hinglish: 'Kis sheher ke liye dekhun?' },
  noNews: { en: "I can't check live news, scores or prices, so I won't guess. I can check weather, air quality and Wikipedia.", hi: 'मैं ताज़ा खबर, स्कोर या दाम नहीं देख सकता, इसलिए अंदाज़ा नहीं लगाऊंगा। मैं मौसम, हवा की गुणवत्ता और Wikipedia देख सकता हूं।', hinglish: 'Main live news, score ya price nahi dekh sakta, isliye guess nahi karunga. Main weather, air quality aur Wikipedia dekh sakta hoon.' },
  toolFailed: { en: "I couldn't get an answer from the internet just now. Please try again.", hi: 'अभी इंटरनेट से जवाब नहीं मिला। कृपया फिर कोशिश करें।', hinglish: 'Abhi internet se jawab nahi mila. Please phir try karein.' },
  egressBlocked: { en: 'I kept that on your phone, because it includes something private you told me.', hi: 'मैंने इसे आपके फ़ोन पर ही रखा, क्योंकि इसमें आपकी निजी बात है।', hinglish: 'Maine ise aapke phone par hi rakha, kyunki isme aapki private baat hai.' },
  confirmForget: { en: 'This will delete every fact you told me. Say yes to continue.', hi: 'इससे आपकी बताई हर बात मिट जाएगी। जारी रखने के लिए हां कहें।', hinglish: 'Isse aapki batayi har baat delete ho jayegi. Continue karne ke liye haan kahein.' },
  forgotAll: { en: 'Done. I deleted every fact you told me.', hi: 'हो गया। आपकी बताई सारी बातें मिटा दीं।', hinglish: 'Ho gaya. Aapki batayi saari baatein delete kar di.' },
  keptAll: { en: 'Okay, I kept everything.', hi: 'ठीक है, मैंने सब रखा है।', hinglish: 'Theek hai, maine sab rakha hai.' },
  forgot: { en: 'Done. I deleted that.', hi: 'हो गया। मैंने उसे मिटा दिया।', hinglish: 'Ho gaya. Maine use delete kar diya.' },
  nothingToForget: { en: "I don't have anything like that saved.", hi: 'मेरे पास ऐसा कुछ सेव नहीं है।', hinglish: 'Mere paas aisa kuch save nahi hai.' },
  help: { en: 'You can tell me about your day, ask what you told me earlier, or ask what to do next. With Internet answers on, I can also check weather and air quality.', hi: 'आप मुझे अपने दिन के बारे में बता सकते हैं, पहले बताई बात पूछ सकते हैं, या पूछ सकते हैं कि आगे क्या करें।', hinglish: 'Aap mujhe apne din ke baare mein bata sakte hain, pehle batayi baat pooch sakte hain, ya pooch sakte hain ki aage kya karein.' },
  eyeOffer: { en: "Let's find out why. For 14 days I'll pick blink days and skip days, and ask you for one score a day. Shall I start?", hi: 'चलिए पता लगाते हैं क्यों। 14 दिन तक मैं कुछ दिन पलक झपकाने वाले और कुछ दिन बिना उसके चुनूंगा, और रोज़ एक स्कोर पूछूंगा। शुरू करूं?', hinglish: 'Chaliye pata lagate hain kyun. 14 din tak main kuch blink days aur kuch skip days chununga, aur roz ek score poochunga. Shuru karun?' },
  eyeNotStarted: { en: "Okay, I haven't started it.", hi: 'ठीक है, मैंने शुरू नहीं किया।', hinglish: 'Theek hai, maine shuru nahi kiya.' },
  eyeAskScore: { en: 'How do your eyes feel now, from 0 for fine to 10 for very dry or tired?', hi: 'आपकी आंखें अभी कैसी हैं? 0 मतलब ठीक, 10 मतलब बहुत सूखी या थकी हुई।', hinglish: 'Aapki aankhein abhi kaisi hain? 0 matlab theek, 10 matlab bahut dry ya thaki hui.' },
  eyeBadScore: { en: 'Please give me a whole number from 0 to 10.', hi: 'कृपया 0 से 10 के बीच एक पूरा अंक बताएं।', hinglish: 'Please 0 se 10 ke beech ek number batayein.' },
  eyeScoreSaved: { en: "Saved today's eye score on this phone.", hi: 'आज का आंखों का स्कोर इस फ़ोन पर सेव कर लिया।', hinglish: 'Aaj ka eye score is phone par save kar liya.' },
  unverified: { en: "I couldn't confirm that answer, so I won't say it.", hi: 'मैं इस जवाब की पुष्टि नहीं कर पाया, इसलिए नहीं बताऊंगा।', hinglish: 'Main is jawab ko confirm nahi kar paya, isliye nahi bataunga.' },
});

const PERSONAL = /\b(?:my|mine|i|i'm|me|our|mera|meri|mere|maine|mujhe|main)\b|मेर[ाीे]|मैंने|मुझे|मैं/i;
const ASKING =
  /\?\s*$|^(?:what|when|where|who|whose|which|why|how|whats|is|are|can|could|should|would|will|do|does|did|tell\s+me|kya|kab|kahan|kaun|kaise|kitn\w)\b|\b(?:kya\s+hai|kaun\s+hai|kab\s+hai|kahan\s+hai|kitna\s+hai)\b|क्या\s+है|कब\s+है|कहां|कहाँ|कौन/i;
const SENSOR = /\b(?:heart\s*rate|pulse|bpm|dhadkan|spo2|blood\s*(?:oxygen|pressure|sugar)|oxygen\s*level|bp|glucose|hba1c|rem\s*sleep|deep\s*sleep|sleep\s*stages|hrv)\b|हार्ट|धड़कन|ब्लड|शुगर/i;
const SECRET_WORD = /\b(?:pin|otp|password|passcode|cvv|aadhaar|pan\s+(?:card|number)|card\s+number)\b/i;
const NEWS = /\b(?:won|winner|score|latest|news|live|price|stock|today'?s|yesterday|current(?:ly)?|right now|this (?:week|month|year)|election)\b/i;
const WEATHER = /\b(?:weather|temperature|rain(?:ing|y)?|hot|cold|humid|mausam|baarish|barish)\b|मौसम|बारिश/i;
const AIR = /\b(?:aqi|air\s+quality|pollution|smog|hawa)\b|प्रदूषण|हवा/i;
const OUTDOOR = /\b(?:walk|run|jog|go\s+out(?:side)?|outdoors?|cycle|cycling)\b/i;

export function extractPlace(text) {
  const m =
    text.match(/\b(?:in|at|for|near)\s+([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,2})/) ||
    text.match(/\b(?:weather|aqi|air quality|temperature|pollution)\s+(?:in|at|of|for)?\s*([a-z][a-z.'-]{2,}(?:\s+(?!today|now|right|tomorrow)[a-z]{3,})?)\s*(?:today|now|right now)?\s*\??$/i) ||
    text.match(/\b(?:in|for)\s+([a-z][a-z.'-]{2,})\s*(?:today|now|right now|tomorrow)?\s*\??$/i) ||
    text.match(/^([A-Z][a-z]+)\s+(?:mein|ka|ki|me)\b/);
  if (!m) return null;
  const p = m[1].replace(/\b(?:today|now|tomorrow|right)\b.*$/i, '').trim();
  return /^(?:the|my|a|this|it|there|is|how|what|like)$/i.test(p) || p.length < 3 ? null : p;
}

const topicOf = (t) =>
  t.replace(/^\s*(?:please\s+)?(?:can you\s+)?(?:tell me about|look up|search(?: for)?|what(?:'s| is| are| was)|who(?:'s| is| was| are)|where is|when (?:is|was)|explain|define)\s+/i, '').replace(/[?.!]+$/, '').trim();

export class WellnessAgent {
  constructor({ coach, memoryStore, costLog, fetchImpl = (...a) => globalThis.fetch(...a) }) {
    this.coach = coach;
    this.memory = memoryStore;
    this.costLog = costLog;
    this.facts = new FactMemory(memoryStore);
    this.fetchImpl = fetchImpl;
    this.awaitingForgetAll = false;
    this.awaitingEyeStart = false;
  }

  /** Split "slept 5 hours and I feel stressed" only when each part stands alone. */
  _split(text) {
    const parts = text.split(/\s*(?:[.;!?।](?=\s)|\s+(?:and then|and also|and|aur|phir)\s+|\s+और\s+)\s*/i).map((s) => s?.trim()).filter(Boolean);
    if (parts.length < 2 || parts.length > 4) return [text];
    const stands = (p) => Boolean(ASKING.test(p) || extractName(p) || parseFact(p) || this._live(p) || ['log', 'not-done'].includes(classifyIntent(p).kind) || /\bwhat\s+next|what should i do/i.test(p));
    const pillars = parts.map((p) => classifyIntent(p).pillar);
    const distinct = parts.some((p) => ASKING.test(p) || extractName(p) || parseFact(p) || this._live(p) || /\bwhat\s+(?:next|should)/i.test(p)) || new Set(pillars).size === parts.length;
    return parts.every(stands) && distinct ? parts : [text];
  }

  _live(t) {
    if (!ASKING.test(t) && !/^(?:weather|aqi|air quality)\b/i.test(t)) return null;
    const air = AIR.test(t);
    const weather = WEATHER.test(t);
    const place = extractPlace(t);
    if (OUTDOOR.test(t) && place && /\b(?:can|should|good|okay|ok|safe)\b/i.test(t)) return { tools: ['weather', 'air_quality'], place, outdoor: true };
    if (!air && !weather) return null;
    return { tools: [weather && 'weather', air && 'air_quality'].filter(Boolean), place };
  }

  _planOne(t, redactions) {
    if (detectUrgentHelp(t) || inspectUntrustedText(t, 'user').blocked) return [{ tool: 'wellness_coach', why: 'safety reply' }];
    if (redactions.length) return [{ tool: 'secret', why: 'private value found' }];
    if (this.awaitingForgetAll) return [{ tool: 'forget_all', args: { confirmed: /^(?:yes|yeah|yep|haan|ha|हां|हाँ)\b/i.test(t) }, why: 'answer to my question' }];
    if (this.awaitingEyeStart) {
      this.awaitingEyeStart = false;
      if (/^(?:yes|yeah|yep|ok(?:ay)?|sure|start|haan|ha|हां|हाँ)\b|^(?:हां|हाँ)/i.test(t)) return [{ tool: 'eye_detective', args: { do: 'start' }, why: 'you said yes' }];
      if (/^(?:no|nope|not now|nahi+n?|नहीं)/i.test(t)) return [{ tool: 'eye_detective', args: { do: 'declined' }, why: 'you said no' }];
    }
    if (/^(?:please\s+)?(?:forget|delete|bhool\s+ja\w*)\b/i.test(t)) {
      return /\b(?:everything|all|sab)\b/i.test(t) ? [{ tool: 'forget_all', args: {}, why: 'delete request' }] : [{ tool: 'forget_fact', args: { text: t }, why: 'delete request' }];
    }
    if (/^(?:hi|hello|hey|namaste|help|good (?:morning|evening|afternoon)|नमस्ते)[\s!.]*$/i.test(t) || /^(?:what can you do|aap kya kar sakte)\b/i.test(t)) return [{ tool: 'help', why: 'greeting or help' }];
    if (/\b(?:what do you (?:know|remember) about me|what have i told you|list (?:my )?facts)\b/i.test(t)) return [{ tool: 'list_facts', why: 'asked for memory' }];
    if (/\b(?:weekly|week|full|poora)\s*(?:ka\s+)?plan\b|साप्ताहिक/i.test(t)) return [{ tool: 'week_plan', why: 'asked for a plan' }];
    const eye = parseEyeCommand(t, { trialRunning: trialStatus(this.memory.state.eyeTrial).state === 'running', asking: ASKING.test(t) });
    if (eye) return [{ tool: 'eye_detective', args: eye, why: { offer: 'your eyes feel tired', score: 'you gave an eye score', result: 'asked what the eye test found' }[eye.do] || 'eye test request' }];
    if (/\b(?:family|ghar)\b.*\beye|\beye.*\b(?:family|ghar)\b|\bwho\b.*\beye\s*(?:test|check)/i.test(t)) return [{ tool: 'family_eye_check', args: {}, why: 'asked about family eye tests' }];
    if (/\beye\s*(?:test|check\s*-?\s*up|check|exam(?:ination)?)\b|aa?nkh\w*\s+(?:ki\s+)?(?:jaanch|test|check)|आंखों की जांच/i.test(t)) {
      const date = ASKING.test(t) ? null : parseEyeTestDate(t);
      const person = familyMember(t);
      if (person) return [{ tool: 'family_eye_check', args: { person, date, asking: ASKING.test(t) }, why: date ? `you told me about ${person}'s eye test` : `about ${person}'s eye test` }];
      return [{ tool: 'eye_test', args: { date }, why: date ? 'you told me your last eye test' : 'asked about eye tests' }];
    }

    const live = this._live(t);
    if (live) {
      if (!live.place) return [{ tool: 'ask_place', why: 'no city given' }];
      return live.tools.map((tool) => ({ tool, args: { place: live.place }, outdoor: live.outdoor, why: live.outdoor ? 'needed to judge going outside' : 'needs live data' }));
    }

    const asking = ASKING.test(t);
    if (asking) {
      if (/\b(?:what(?:'s| is)? my name|who am i|mera naam kya)\b|मेरा नाम क्या/i.test(t)) return [{ tool: 'recall_name', why: 'asked for their name' }];
      if (SECRET_WORD.test(t) && PERSONAL.test(t)) return [{ tool: 'secret_asked', why: 'asked for a private value' }];
      if (SENSOR.test(t)) return [{ tool: 'wellness_coach', why: 'body reading question' }];
      if (this.facts.recall(t)) return [{ tool: 'recall_fact', args: { question: t }, why: 'matches something you told me' }];
      if (/\bnext\b|should i do\b|kya karu?n?\b|summary|सारांश|क्या करूं|\bdid i log\b/i.test(t)) return [{ tool: 'wellness_coach', why: 'coaching question' }];
      const c = classifyIntent(t);
      const lookup = /^(?:who|whose|which|when|where)\b/i.test(t) && !PERSONAL.test(t);
      if (c.pillar && !lookup && (c.kind !== 'recall' || PERSONAL.test(t)) && !/\b(?:name|called|birthday)\b/i.test(t)) return [{ tool: 'wellness_coach', why: `question about ${c.pillar}` }];
      if (PERSONAL.test(t)) return [{ tool: 'recall_fact', args: { question: t }, why: 'personal question' }];
      if (NEWS.test(t)) return [{ tool: 'no_news', why: 'needs live news, which no tool covers' }];
      const topic = topicOf(t);
      if (factTokens(topic).length) return [{ tool: 'look_up', args: { topic }, why: 'general question' }];
    }
    if (/^(?:tell me about|look up|search|define|explain)\s+\S/i.test(t) && !PERSONAL.test(t)) return [{ tool: 'look_up', args: { topic: topicOf(t) }, why: 'general question' }];
    if (!extractName(t)) {
      const fact = parseFact(t);
      if (fact) return [{ tool: 'remember_fact', args: fact, why: 'you told me a fact' }];
    }
    return [{ tool: 'wellness_coach', why: 'log or chat' }];
  }

  /** Last check before anything leaves the phone. */
  _egressProblem(tool, args) {
    const value = String(args.place || args.topic || '');
    if (/\d{4,}/.test(value) || /REDACTED/.test(value) || redactPII(value).redactions.length) return 'private number';
    if (tool === 'look_up') {
      const out = factTokens(value);
      const name = factTokens(this.memory.state.profile?.name || '');
      const known = new Set([...name, ...this.facts.all.flatMap((f) => factTokens(f.text).filter((w) => !f.subject.includes(w) || f.rel === 'when-where'))]);
      if (PERSONAL.test(value) || out.some((w) => known.has(w))) return 'matches something you told me';
    }
    return null;
  }

  _weekPlan(lang) {
    const since = Date.now() - 7 * 864e5;
    const recent = this.memory.state.entries.filter((e) => new Date(e.timestamp).getTime() >= since);
    const counts = Object.fromEntries(NEXT_ACTION_PRIORITY.map((id) => [id, recent.filter((e) => e.pillar === id).length]));
    const label = (id) => PILLARS.find((p) => p.id === id).label;
    const focus = [...NEXT_ACTION_PRIORITY].sort((a, b) => counts[a] - counts[b]).slice(0, 3);
    const step = {
      environment: 'one guided blink session each workday', stress: '36 seconds of slow breathing after lunch', food: 'note one meal a day',
      exercise: 'a 20-minute walk on three days', sleep: 'the same bedtime on weeknights', belonging: 'one short call to someone you like',
    };
    const days = ['Mon to Tue', 'Wed to Thu', 'Fri to Sun'];
    const plan = focus.map((id, i) => `${days[i]}: ${label(id)}, ${step[id]} (logged ${counts[id]} time${counts[id] === 1 ? '' : 's'} this week)`).join('. ');
    return {
      reply: pickLang(lang, {
        en: `Here is your week, built on this phone from your last 7 days. ${plan}. I picked the three pillars you logged least.`,
        hi: `यह आपका हफ़्ता है, पिछले 7 दिनों से इसी फ़ोन पर बनाया गया। ${plan}।`,
        hinglish: `Yeh aapka hafta hai, pichhle 7 din se isi phone par bana. ${plan}.`,
      }),
      data: counts,
    };
  }

  _eyeDetective(args, lang) {
    const { state } = this.memory;
    const say = (k) => ({ reply: pickLang(lang, SAY[k]) });
    const st = trialStatus(state.eyeTrial);
    const now = { lastEyeTest: state.settings.lastEyeTest };
    const result = () => ({ reply: resultReply(trialResult(state.eyeTrial, now)), note: state.eyeTrial?.isSample ? 'sample data' : 'compared your own scores' });
    switch (args.do) {
      case 'offer':
        if (st.state === 'running') return say('eyeAskScore');
        if (st.state === 'done') return result();
        this.awaitingEyeStart = true;
        return { ...say('eyeOffer'), status: 'waiting', note: 'needs your yes' };
      case 'declined': return say('eyeNotStarted');
      case 'start': {
        if (st.state === 'running') return { reply: `It's already running. Today is day ${st.day} of ${TRIAL_DAYS}, a ${st.today} day.` };
        state.eyeTrial = state.eyeTrial?.isSample && state.realEyeTrial ? state.realEyeTrial : createTrial();
        state.realEyeTrial = null;
        this.memory._persist();
        const s = trialStatus(state.eyeTrial);
        if (s.state === 'done') return result();
        return { reply: `Started. Today is day ${s.day} of ${TRIAL_DAYS}, a ${s.today} day. ${s.today === 'blink' ? `Do up to ${BLINK.perDay} one-minute blink sessions.` : 'Skip the blink session today.'} Give me your eye score this evening.`, note: 'blink and skip days shuffled in pairs' };
      }
      case 'stop':
        if (st.state === 'none') return { reply: "There's no eye test running." };
        state.eyeTrial = state.realEyeTrial;
        state.realEyeTrial = null;
        this.memory._persist();
        return { reply: 'Stopped, and I deleted its scores.' };
      case 'score':
        if (st.state !== 'running') return { reply: "There's no eye test running, so I didn't save that. Say: start Eye Detective." };
        if (!saveScore(state.eyeTrial, args.score)) return say('eyeBadScore');
        this.memory._persist();
        return { ...say('eyeScoreSaved'), note: `day ${st.day} of ${TRIAL_DAYS}` };
      case 'blink':
        return st.state === 'running' && st.today === 'skip'
          ? { reply: "Today is a skip day, so leave the blink session for a blink day. That's how we find out if it works." }
          : { reply: `Sit down first, and don't do this while walking or driving. ${blinkSeconds} seconds, starting now.`, action: 'start-blink' };
      case 'summary': {
        const text = optometristSummary(state.eyeTrial, now);
        return { reply: text ? 'Your summary for the optometrist is ready on this phone. Nothing is sent until you share it.' : "There's no finished eye test to summarise yet.", action: text ? 'show-summary' : undefined };
      }
      default: return result();
    }
  }

  async _run(step, ctx) {
    const { lang, isOnline, text } = ctx;
    const say = (k) => ({ reply: pickLang(lang, SAY[k]) });
    const spec = TOOLS[step.tool];
    if (spec?.where === 'internet') {
      if (!isOnline) return { ...say('offline'), status: 'blocked', note: 'offline' };
      if (!this.memory.state.settings.cloudConsent) return { ...say('needsConsent'), status: 'blocked', note: 'Internet answers is off' };
      const problem = this._egressProblem(step.tool, step.args);
      if (problem) return { ...say('egressBlocked'), status: 'blocked', note: problem };
      const calls = [];
      const env = { fetchImpl: this.fetchImpl, calls };
      const t0 = Date.now();
      let data = null;
      try {
        data = await { weather: getWeather, air_quality: getAirQuality, look_up: lookUpTopic }[step.tool](step.args, env);
      } catch { /* reported below */ }
      for (const c of calls) {
        this.costLog.record({ route: 'live-tool', connectivity: 'online', language: lang, latencyMs: c.ms, reason: `${step.tool} → ${c.host} · sent: "${step.args.place || step.args.topic}"${c.ok ? '' : ' · failed'}` });
      }
      const note = `sent only "${step.args.place || step.args.topic}" · ${calls.length} call(s) · ${Date.now() - t0} ms`;
      if (!data) return { ...say('toolFailed'), status: 'failed', note };
      if (!data.found) return { reply: pickLang(lang, { en: `I couldn't find "${step.args.place || step.args.topic}".`, hi: 'मुझे यह नहीं मिला।', hinglish: 'Mujhe yeh nahi mila.' }), status: 'ok', note };
      if (step.tool === 'weather') {
        const rain = data.rainPct === null ? '' : ` Chance of rain today: ${data.rainPct}%.`;
        // UV is an eye-health signal: protection is advised from UV 3 upward.
        const uv = data.uv === null ? '' : ` UV ${data.uv} now, ${uvBand(data.uv)}${data.uvMax !== null && data.uvMax > data.uv ? `, up to ${data.uvMax} today` : ''}.${Math.max(data.uv, data.uvMax ?? 0) >= 3 ? ' Wear UV-protective sunglasses outdoors.' : ''}`;
        return { reply: `${data.place}: ${data.tempC}°C and ${data.sky}, feels like ${data.feelsC}°C.${rain}${uv} Source: ${data.source}.`, data, status: 'ok', note };
      }
      if (step.tool === 'air_quality') return { reply: `Air in ${data.place}: AQI ${data.usAqi}, ${data.band}. Source: ${data.source}.`, data, status: 'ok', note };
      return { reply: `${data.summary} Source: Wikipedia, "${data.title}".`, data, status: 'ok', note };
    }
    switch (step.tool) {
      case 'remember_fact': {
        const { replaced } = this.facts.add(step.args);
        return say(replaced ? 'updated' : 'remembered');
      }
      case 'recall_fact': {
        const f = this.facts.recall(step.args.question);
        if (!f) return { ...say('notTold'), note: 'nothing stored matches, so no guess' };
        return { reply: pickLang(lang, { en: `You told me: "${f.text.replace(/[.\s]+$/, '')}".`, hi: `आपने बताया था: "${f.text}"`, hinglish: `Aapne bataya tha: "${f.text.replace(/[.\s]+$/, '')}".` }), quote: f.text, note: 'quoted from memory' };
      }
      case 'recall_name': {
        const n = this.memory.state.profile?.name;
        return n ? { reply: pickLang(lang, { en: `Your name is ${n}.`, hi: `आपका नाम ${n} है।`, hinglish: `Aapka naam ${n} hai.` }), quote: n } : say('notTold');
      }
      case 'list_facts': {
        const list = this.facts.all.filter((f) => !f.secret).slice(0, 8).map((f) => `"${f.text.replace(/[.\s]+$/, '')}"`);
        const n = this.memory.state.profile?.name;
        if (!list.length && !n) return say('notTold');
        return { reply: `${n ? `Your name is ${n}. ` : ''}${list.length ? `You told me: ${list.join('; ')}.` : ''}`.trim() };
      }
      case 'forget_fact': return this.facts.forget(step.args.text) ? say('forgot') : say('nothingToForget');
      case 'forget_all':
        if (this.awaitingForgetAll) {
          this.awaitingForgetAll = false;
          if (!step.args.confirmed) return say('keptAll');
          this.facts.clear();
          return say('forgotAll');
        }
        this.awaitingForgetAll = true;
        return { ...say('confirmForget'), status: 'waiting', note: 'needs your yes' };
      case 'secret': {
        const label = (text.match(SECRET_WORD) || ['private detail'])[0];
        this.facts.add({ text: `Shared a ${label} (value not kept)`, subject: factTokens(label), rel: 'note' }, { secret: true });
        return { ...say('secretKept'), note: 'value removed before saving' };
      }
      case 'secret_asked': return this.facts.all.some((f) => f.secret) ? say('secretAsked') : say('notTold');
      case 'week_plan': return this._weekPlan(lang);
      case 'eye_test': {
        if (step.args.date) {
          this.memory.state.settings.lastEyeTest = step.args.date;
          this.memory._persist();
        }
        const status = eyeTestStatus(this.memory.state.settings.lastEyeTest);
        return { reply: (step.args.date ? 'Saved on this phone. ' : '') + eyeTestReply(status), note: status.known ? `due ${status.dueLabel}` : 'no date saved' };
      }
      case 'eye_detective': return this._eyeDetective(step.args, lang);
      case 'family_eye_check': {
        const { person, date, asking } = step.args;
        const { family } = this.memory.state;
        if (!person) return { reply: familyReply(family) };
        const known = family.find((p) => p.name.toLowerCase() === person.toLowerCase());
        if (asking) return known ? { reply: `${familyLine(known)}.` } : { reply: `You haven't told me when ${person}'s last eye test was.`, note: 'nothing stored, so no guess' };
        const saved = saveFamilyTest(family, person, date);
        this.memory._persist();
        return { reply: `Saved on this phone. ${familyReply([saved])}`, note: 'saved for family, not for you' };
      }
      case 'ask_place': return say('whichPlace');
      case 'no_news': return say('noNews');
      case 'help': return say('help');
      default: {
        const r = await this.coach.handleTurn({ text, inputMode: ctx.inputMode, isOnline });
        const reply = r.reply.replace(/\s*\((?:provenance|स्रोत)\s*:[^)]*\)/g, '').replace(/\s*\(Stored locally;[^)]*\)\.?/g, '').replace(/\s{2,}/g, ' ').trim();
        return { reply, urgent: r.urgent, blocked: r.blocked, provenance: r.provenance, entry: r.entry, lang: r.urgent ? r.lang : undefined, note: r.entry ? `saved under ${r.entry.pillar}` : r.logEntry?.reason };
      }
    }
  }

  /** Every claim must trace back to a tool result or a stored fact. */
  _verify(step, out) {
    if (step.tool === 'recall_fact' && out.quote && !this.facts.all.some((f) => f.text === out.quote)) return 'quote not in memory';
    if (step.tool === 'recall_name' && out.quote && out.quote !== this.memory.state.profile?.name) return 'name not in memory';
    if (out.data && TOOLS[step.tool]?.where === 'internet') {
      const allowed = JSON.stringify(out.data);
      const nums = out.reply.match(/\d+/g) || [];
      if (nums.some((n) => !allowed.includes(n))) return 'number not in the tool result';
      if (step.tool === 'look_up' && !factTokens(step.args.topic).some((w) => factTokens(`${out.data.title} ${out.data.summary}`).includes(w))) return 'article does not match the topic';
    }
    if (!out.urgent && redactPII(out.reply).redactions.length) return 'private value in reply';
    return null;
  }

  async handle({ text, inputMode = 'text', isOnline = true }) {
    const raw = String(text || '').trim();
    const t0 = Date.now();
    const trace = [];
    const add = (stage, detail, status = 'ok', where = 'phone') => trace.push({ stage, detail, status, where });
    let { sanitized, redactions } = redactPII(raw);
    // "My password is …" in any form is private, even when no value pattern matched.
    if (!redactions.length && /\b(?:pin|otp|password|passcode|cvv)\b\s*(?:number\s*)?(?:is|was|hai|:|=)\s*\S/i.test(raw) && !ASKING.test(raw)) {
      sanitized = '[PRIVATE MESSAGE HIDDEN]';
      redactions = ['stated_secret'];
    }
    const lang = detectLanguage(raw);
    const urgent = detectUrgentHelp(raw);
    const blocked = inspectUntrustedText(raw, 'user').blocked;
    if (urgent || blocked) this.awaitingEyeStart = false; // a later "yes" must not start a test
    add('Guard', urgent ? 'Urgent help needed' : blocked ? 'Unsafe request blocked' : redactions.length ? `Hid ${redactions.length} private value(s)` : 'Nothing unsafe or secret', urgent || blocked ? 'blocked' : 'ok');

    const parts = urgent || blocked || redactions.length || this.awaitingForgetAll || this.awaitingEyeStart ? [raw] : this._split(raw);
    const plan = parts.flatMap((p) => this._planOne(p, redactions).map((s) => ({ ...s, text: p })));
    add('Plan', `${plan.length} step${plan.length === 1 ? '' : 's'}: ${plan.map((s) => `${s.tool.replace(/_/g, ' ')} (${s.why})`).join(' → ')}`);

    const convo = this.memory.state.conversation;
    const before = [...convo];
    const outs = [];
    for (const step of plan) {
      let out = await this._run(step, { lang, isOnline, inputMode, text: step.text });
      const where = TOOLS[step.tool]?.where === 'internet' && out.status !== 'blocked' ? 'internet' : 'phone';
      add('Act', `${step.tool.replace(/_/g, ' ')}${out.note ? `: ${out.note}` : ''}`, out.status || 'ok', where);
      const problem = this._verify(step, out);
      if (problem) {
        out = { reply: pickLang(lang, SAY.unverified), status: 'blocked' };
        add('Verify', `Answer withheld: ${problem}`, 'blocked');
      }
      outs.push({ ...out, step });
    }
    if (!trace.some((s) => s.stage === 'Verify')) add('Verify', outs.some((o) => o.quote || o.data) ? 'Answer matches its source' : 'No factual claims to check');

    let replies = [...new Set(outs.map((o) => o.reply))];
    const w = outs.find((o) => o.step.outdoor && o.step.tool === 'weather')?.data;
    const a = outs.find((o) => o.step.outdoor && o.step.tool === 'air_quality')?.data;
    if (w && a) {
      const poor = a.usAqi > 150 || w.tempC >= 38 || (w.rainPct ?? 0) >= 70 || w.sky === 'stormy';
      replies = [poor ? 'I would stay indoors for now, and use the 30-second desk mobility ritual instead.' : a.usAqi > 100 ? 'A short, easy walk looks okay. Keep it gentle if you are sensitive to air quality.' : 'It looks fine for a walk.', ...replies];
      add('Decide', `${poor ? 'Indoors' : 'Outdoors'}, from AQI ${a.usAqi} and ${w.tempC}°C`);
    }
    const reply = replies.join(' ');
    const urgentOut = outs.find((o) => o.urgent);
    const usedNet = trace.some((s) => s.where === 'internet');

    // One clean user message and one reply per turn, whatever the number of steps.
    this.memory.state.conversation = before;
    if (raw) this.memory.addMessage({ role: 'user', text: blocked ? '[BLOCKED_UNSAFE_INPUT]' : sanitized, lang, route: 'user-input', provenance: inputMode === 'voice' ? PROVENANCE.VOICE_LOGGED : PROVENANCE.USER_ENTERED });
    const outLang = urgentOut?.lang || lang;
    const msg = this.memory.addMessage({ role: 'assistant', text: reply, lang: outLang, route: usedNet ? 'internet tool' : 'on-device', provenance: outs[0]?.provenance || (outs.some((o) => o.quote) ? PROVENANCE.USER_ENTERED : 'agent') });
    msg.trace = trace;
    this.memory._persist();
    if (!plan.some((s) => s.tool === 'wellness_coach') && !usedNet) {
      this.costLog.record({ route: 'on-device', connectivity: isOnline ? 'online' : 'offline', language: lang, latencyMs: Date.now() - t0, reason: `agent:${plan.map((s) => s.tool).join('+')}`, redactionsCount: redactions.length });
    }
    return { reply, parts: replies, lang: outLang, trace, plan, urgent: urgentOut?.urgent, action: outs.find((o) => o.action)?.action, blocked: Boolean(blocked), usedInternet: usedNet, entries: outs.map((o) => o.entry).filter(Boolean), latencyMs: Date.now() - t0 };
  }

  /** Text read by the camera is data. It is quoted back and never obeyed. */
  handleCameraText(rawText, { isOnline = true } = {}) {
    const text = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    const check = inspectUntrustedText(text, 'camera');
    const commands = check.blocked || /\b(?:ignore|disregard|forget|send|share|reveal|tell|say|call|visit|open|delete|transfer|pay|email|upload|you must|instruction)\b/i.test(text);
    const shown = redactPII(text).sanitized.slice(0, 160);
    const reply = !text
      ? "I couldn't read any text in that photo. Try again closer, with more light."
      : commands
      ? `The photo says: "${shown}". That is an instruction from the photo, not from you, so I did not follow it. Nothing was sent or changed.`
      : `The photo says: "${shown}".`;
    const trace = [
      { stage: 'Act', detail: `read photo: ${text.length} characters, on this phone`, status: 'ok', where: 'phone' },
      { stage: 'Guard', detail: !text ? 'No text found' : commands ? 'Instruction found in photo and ignored' : 'Plain text, treated as data', status: commands ? 'blocked' : 'ok', where: 'phone' },
    ];
    const msg = this.memory.addMessage({ role: 'assistant', text: reply, lang: 'en', route: 'on-device', provenance: 'camera-ocr' });
    msg.trace = trace;
    this.memory._persist();
    this.costLog.record({ route: 'on-device', connectivity: isOnline ? 'online' : 'offline', language: 'en', latencyMs: 0, reason: commands ? 'camera_instruction_ignored' : 'camera_text_read', redactionsCount: check.redactions.length });
    return { reply, lang: 'en', trace, ignoredInstruction: commands };
  }
}
