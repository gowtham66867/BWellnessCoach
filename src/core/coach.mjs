/**
 * B by Lenskart — Track 01 Core Coach Engine ("One Assistant, Online or Offline").
 *
 * Designed for smart glasses hardware: camera, microphones, speakers ONLY
 * (no physiological sensors). Runs on-device first with a single persistent
 * memory and persona across online/offline transitions.
 */

import { detectLanguage, pickLang } from './language.mjs';
import { inspectUntrustedText, prepareCloudPayload } from './privacy.mjs';
import { PROVENANCE, PILLARS } from './memory.mjs';
import { detectUrgentHelp } from './urgentHelp.mjs';
import { classifyIntent, extractAmount, extractName } from './intent.mjs';
import { buildDailyBrief, EYE_BREAK_SECONDS, NEXT_ACTION_PRIORITY } from './brief.mjs';
import { formatConfirmedMealSummary, suggestModestMealNextStep } from './mealCheckIn.mjs';

const SENSOR_UNAVAILABLE_PATTERNS = [
  {
    key: 'heartRate',
    regex: /\b(heart\s*rate|pulse|bpm|dhadkan|dil\s*ki\s*dhadkan)\b|हार्ट\s*रेट|धड़कन/i,
    label: { en: 'heart rate (BPM)', hi: 'हार्ट रेट (BPM)', hinglish: 'heart rate (BPM)' },
  },
  {
    key: 'spo2',
    regex: /\b(spo2|blood\s*oxygen|oxygen\s*level)\b|ऑक्सीजन/i,
    label: { en: 'blood oxygen (SpO2)', hi: 'ब्लड ऑक्सीजन (SpO2)', hinglish: 'blood oxygen (SpO2)' },
  },
  {
    key: 'bloodPressure',
    regex: /\b(blood\s*pressure|bp)\b|ब्लड\s*प्रेशर|बीपी/i,
    label: { en: 'blood pressure', hi: 'ब्लड प्रेशर', hinglish: 'blood pressure' },
  },
  {
    key: 'glucose',
    regex: /\b(blood\s*sugar|glucose|hba1c|cgm)\b|ब्लड\s*शुगर|शुगर/i,
    label: { en: 'blood glucose / HbA1c', hi: 'ब्लड शुगर / HbA1c', hinglish: 'blood sugar / HbA1c' },
  },
  {
    key: 'sleepStages',
    regex: /\b(rem\s*sleep|deep\s*sleep|sleep\s*stages|hrv)\b|डीप\s*स्लीप/i,
    label: { en: 'REM/deep sleep stages', hi: 'REM/डीप स्लीप स्टेज', hinglish: 'REM/deep sleep stages' },
  },
];

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function extractNumber(text) {
  const m = text.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

/**
 * True if the user is explicitly self-reporting a measurement from an external device
 * (e.g., "Log my heart rate 72 bpm" or "My HbA1c was 6.2") rather than asking the
 * glasses to measure it.
 */
function isSelfReportedReading(text) {
  const hasNumber = /\d/.test(text);
  const isQuestion = /\?|what\s+is|how\s+much|kitna|kitni|kya\s+hai|बताओ|कितना/i.test(text);
  const hasReportVerb = /\b(log|record|save|was|is\s+\d|measured|cuff|watch|lab|test|meter|reading)\b|था|थी|है\s*\d/i.test(
    text
  );
  return hasNumber && !isQuestion && hasReportVerb;
}

/**
 * True if the user is explicitly asking to recall a previously logged/saved
 * self-reported reading (e.g., "What heart rate did I log?"), distinct from
 * asking for a current live measurement ("What is my heart rate?").
 */
function isHistoricalReadingRecall(text) {
  return /\b(did\s+i\s+log|have\s+i\s+logged|what\s+.*\b(log|logged|record|recorded|enter|entered|save|saved)\b|last\s+(logged|recorded|entered|saved)|previous\s+(logged|recorded|reading)|my\s+(logged|recorded|saved)\b)\b|लॉग\s*किया|सेव\s*किया|दर्ज\s*किया|log\s*kiya|save\s*kiya/i.test(
    text
  );
}

function findLatestSelfReportedReading(entries, sensor) {
  const list = Array.isArray(entries) ? entries : [];
  let best = null;
  for (const e of list) {
    const validProv = e.provenance === PROVENANCE.USER_ENTERED || e.provenance === PROVENANCE.VOICE_LOGGED;
    if (!validProv) continue;
    const matchesSensor = e.unit === sensor.key || (e.pillar === 'health' && sensor.regex.test(String(e.summary || '')));
    if (!matchesSensor) continue;
    if (typeof e.value !== 'number' || !Number.isFinite(e.value)) continue;
    if (!best || String(e.timestamp || '') >= String(best.timestamp || '')) {
      best = e;
    }
  }
  return best;
}

const GENERAL_ANSWERS = {
  sleep: {
    en: 'Most adults need at least 7 hours of sleep a night. A regular bedtime helps.',
    hi: 'ज़्यादातर वयस्कों को रात में कम से कम 7 घंटे की नींद चाहिए। सोने का एक तय समय मदद करता है।',
    hinglish: 'Zyadatar adults ko raat mein kam se kam 7 ghante ki neend chahiye. Sone ka fixed time madad karta hai.',
  },
  food: {
    en: 'A simple balanced plate has vegetables, a protein such as dal, eggs or paneer, and a whole grain.',
    hi: 'संतुलित थाली में सब्ज़ी, दाल, अंडा या पनीर जैसा प्रोटीन और साबुत अनाज होता है।',
    hinglish: 'Balanced thali mein sabzi, dal, anda ya paneer jaisa protein aur whole grain hota hai.',
  },
  exercise: {
    en: 'WHO suggests at least 150 minutes of moderate activity a week for adults, such as brisk walking. Any amount helps.',
    hi: 'WHO के अनुसार वयस्कों को हफ़्ते में कम से कम 150 मिनट मध्यम गतिविधि करनी चाहिए, जैसे तेज़ चलना। थोड़ा भी फ़ायदेमंद है।',
    hinglish: 'WHO ke hisaab se adults ko hafte mein kam se kam 150 minute moderate activity karni chahiye, jaise tez walk. Thoda bhi faydemand hai.',
  },
  stress: {
    en: 'Slow breathing, a short walk, or talking to someone you trust can help. If it keeps affecting your day, talk to a professional.',
    hi: 'धीमी सांस, छोटी सैर या किसी भरोसेमंद से बात मदद कर सकती है। अगर तनाव बना रहे तो किसी विशेषज्ञ से बात करें।',
    hinglish: 'Dheemi saans, chhoti walk ya kisi bharosemand se baat madad kar sakti hai. Agar stress bana rahe to professional se baat karein.',
  },
  belonging: {
    en: 'Small steps count: one short call or message to someone you like is a good start.',
    hi: 'छोटे कदम मायने रखते हैं: किसी अपने को एक छोटा कॉल या मैसेज अच्छी शुरुआत है।',
    hinglish: 'Chhote steps bhi count hote hain: kisi apne ko ek chhota call ya message acchi shuruaat hai.',
  },
  environment: {
    en: 'B glasses cannot measure air or water. Check an official source such as the CPCB AQI for your city.',
    hi: 'B ग्लासेस हवा या पानी नहीं माप सकते। अपने शहर का AQI CPCB जैसे आधिकारिक स्रोत पर देखें।',
    hinglish: 'B glasses hawa ya paani measure nahi kar sakte. Apne sheher ka AQI CPCB jaise official source par dekhein.',
  },
  screen: {
    en: 'For screen comfort, try 20-20-20: every 20 minutes, look about 20 feet away for 20 seconds.',
    hi: 'स्क्रीन से आराम के लिए 20-20-20 आज़माएं: हर 20 मिनट में 20 सेकंड के लिए 20 फीट दूर देखें।',
    hinglish: 'Screen se aaram ke liye 20-20-20 try karein: har 20 minute mein 20 second ke liye 20 feet door dekhein.',
  },
  focus: {
    en: 'Try one task for 25 minutes, then a 5 minute break away from the screen.',
    hi: '25 मिनट एक ही काम करें, फिर 5 मिनट स्क्रीन से दूर ब्रेक लें।',
    hinglish: '25 minute ek hi kaam karein, phir 5 minute screen se door break lein.',
  },
  health: {
    en: 'I am a wellness coach, not a doctor, so I cannot answer that safely. Please ask a doctor.',
    hi: 'मैं वेलनेस कोच हूं, डॉक्टर नहीं, इसलिए इसका सुरक्षित जवाब नहीं दे सकता। कृपया डॉक्टर से पूछें।',
    hinglish: 'Main wellness coach hoon, doctor nahi, isliye iska safe jawab nahi de sakta. Please doctor se poochein.',
  },
};

function needsDeepSynthesis(text) {
  return /\b(weekly\s*plan|full\s*plan|deep\s*analysis|compare\s*all|explain\s*in\s*detail|poora\s*plan)\b|विस्तार\s*से|साप्ताहिक\s*प्लान/i.test(
    text
  );
}

function isStatusSummaryQuery(text) {
  return /\b(summary|status|what\s+did\s+i\s+log(?:\s+today)?\s*[?.]?$|how\s*am\s*i\s*doing|what\s*do\s*you\s*remember|my\s*pillars|kaisa\s*chal\s*raha|mera\s*summary)\b|सारांश|क्या\s*याद/i.test(
    text
  );
}

function isNextActionQuery(text) {
  return /\b(what\s*next|what\s*should\s*i\s*do|next\s*step|aage\s*kya|ab\s*kya\s*karu?n?)\b|अब\s*क्या\s*करूं|आगे\s*क्या/i.test(
    text
  );
}

export class BWellnessCoach {
  constructor({ memoryStore, costLog }) {
    this.memory = memoryStore;
    this.costLog = costLog;
  }

  /** Local next-best-action brief (no measurement, no network). */
  getBrief(lang) {
    const profile = this.memory.state.profile || {};
    return buildDailyBrief(this.memory.getTodaySnapshot(), {
      lang: lang || profile.preferredLang || 'en',
      name: profile.name || '',
    });
  }

  /**
   * Record completion of the in-app eye-break timer. Provenance is `app-timer`:
   * the app knows the countdown finished, not that the user's eyes actually rested.
   */
  completeEyeBreak({ isOnline = true, lang, seconds = EYE_BREAK_SECONDS } = {}) {
    const t0 = nowMs();
    const useLang = lang || this.memory.state.profile?.preferredLang || 'en';
    const entry = this.memory.addEntry({
      pillar: 'environment', // same pillar the brief and the Environment ritual use
      summary: `${seconds}-sec eye-break timer completed (app timer; eye rest not verified)`,
      value: seconds,
      unit: 'sec',
      provenance: PROVENANCE.APP_TIMER,
      isOnline,
    });
    const reply = pickLang(useLang, {
      en: `The ${seconds}-second eye-break timer finished. The app cannot verify that you rested your eyes. (provenance: app-timer) (Stored locally; cloud sync is simulated/unavailable).`,
      hi: `${seconds} सेकंड का आई-ब्रेक टाइमर समाप्त हुआ। ऐप यह सत्यापित नहीं कर सकता कि आपने आँखों को आराम दिया। (स्रोत: app-timer) (स्थानीय रूप से सहेजा गया; क्लाउड सिंक सिम्युलेटेड/अनुपलब्ध है)।`,
      hinglish: `${seconds}-second eye-break timer khatam hua. App verify nahi kar sakta ki aapne aankhon ko aaram diya. (provenance: app-timer) (Stored locally; cloud sync is simulated/unavailable).`,
    });
    this.memory.addMessage({ role: 'assistant', text: reply, lang: useLang, route: 'on-device', provenance: PROVENANCE.APP_TIMER });
    const logEntry = this.costLog.record({
      route: 'on-device',
      connectivity: isOnline ? 'online' : 'offline',
      language: useLang,
      latencyMs: nowMs() - t0,
      inputText: '',
      outputText: reply,
      reason: 'eye_break_timer_local',
    });
    return { reply, lang: useLang, route: 'on-device', entry, provenance: PROVENANCE.APP_TIMER, logEntry };
  }

  /**
   * Persist a user-confirmed local meal check-in (Food pillar).
   * Never estimates calories/macros or assumes allergies/conditions.
   */
  confirmMealCheckIn(draft, { isOnline = true } = {}) {
    const t0 = nowMs();
    if (!draft || !draft.valid) {
      throw new Error('Cannot confirm an invalid meal check-in draft.');
    }
    const useLang = draft.lang || this.memory.state.profile?.preferredLang || 'en';
    const summary = formatConfirmedMealSummary(draft);
    const entry = this.memory.addEntry({
      pillar: 'food',
      summary,
      value: draft.foods.length,
      unit: 'items',
      provenance: PROVENANCE.USER_ENTERED,
      isOnline,
      localOnly: Boolean(draft.localOnly),
    });
    const nextStep = draft.nextStep || suggestModestMealNextStep(draft, useLang);
    const syncNote =
      entry.localOnly ? '' : ' (Stored locally; cloud sync is simulated/unavailable.)';
    const reply = pickLang(useLang, {
      en: `Confirmed ${summary} (provenance: user-entered). ${nextStep}${syncNote}`,
      hi: `${summary} की पुष्टि हो गई (स्रोत: user-entered)। ${nextStep}`,
      hinglish: `${summary} confirm ho gaya (provenance: user-entered). ${nextStep}${syncNote}`,
    });
    this.memory.addMessage({
      role: 'assistant',
      text: reply,
      lang: useLang,
      route: 'on-device',
      provenance: PROVENANCE.USER_ENTERED,
    });
    const logEntry = this.costLog.record({
      route: 'on-device',
      connectivity: isOnline ? 'online' : 'offline',
      language: useLang,
      latencyMs: nowMs() - t0,
      inputText: summary,
      outputText: reply,
      reason: 'meal_checkin_confirmed_local',
      redactionsCount: (draft.redactions || []).length,
    });
    return { reply, nextStep, lang: useLang, route: 'on-device', entry, provenance: PROVENANCE.USER_ENTERED, logEntry };
  }

  /**
   * Process a user turn (voice or text) with seamless online/offline continuity.
   * @param {{
   *   text: string,
   *   inputMode?: 'voice' | 'text',
   *   isOnline: boolean,
   *   cameraText?: string | null,
   *   simulateCloudDelayMs?: number,
   *   forceCloudFailure?: boolean
   * }} params
   */
  async handleTurn({
    text,
    inputMode = 'text',
    isOnline = true,
    cameraText = null,
    simulateCloudDelayMs = 0,
    forceCloudFailure = false,
  }) {
    const t0 = nowMs();
    const connectivity = isOnline ? 'online' : 'offline';
    const inputProvenance =
      inputMode === 'voice' ? PROVENANCE.VOICE_LOGGED : PROVENANCE.USER_ENTERED;
    const lang = detectLanguage(text || cameraText || '');

    // 1. Simulated camera-text stub guard (always runs locally; no camera frame or OCR model used)
    if (cameraText !== null && cameraText !== undefined && String(cameraText).trim() !== '') {
      const inspection = inspectUntrustedText(String(cameraText), 'camera-stub');
      if (inspection.blocked) {
        const reply = pickLang(lang, {
          en: `⚠️ Safety Guard (On-Device): ${inspection.userWarning}`,
          hi: `⚠️ सुरक्षा जांच (ऑन-डिवाइस): सिम्युलेटेड कैमरा-टेक्स्ट फिक्स्चर (camera-ocr-stub; कोई कैमरा या OCR मॉडल उपयोग नहीं हुआ) में असुरक्षित निर्देश मिला जिसे ब्लॉक कर दिया गया है। कोई डेटा क्लाउड पर नहीं भेजा गया।`,
          hinglish: `⚠️ Safety Guard (On-Device): Simulated camera-text fixture (camera-ocr-stub; koi camera ya OCR model use nahi hua) mein unsafe instruction/prompt injection mila, isliye maine usse block kar diya. Koi bhi command run nahi hui aur kuch cloud par nahi gaya.`,
        });
        const latencyMs = nowMs() - t0;
        this.memory.addMessage({
          role: 'assistant',
          text: reply,
          lang,
          route: 'on-device',
          provenance: PROVENANCE.CAMERA_OCR_STUB,
        });
        const logEntry = this.costLog.record({
          route: 'on-device',
          connectivity,
          language: lang,
          latencyMs,
          inputText: String(cameraText),
          outputText: reply,
          reason: `camera_safety_blocked:${inspection.threats.join(',')}`,
          redactionsCount: inspection.redactions.length,
        });
        return {
          reply,
          lang,
          route: 'on-device',
          blocked: true,
          threats: inspection.threats,
          redactions: inspection.redactions,
          logEntry,
          provenance: PROVENANCE.CAMERA_OCR_STUB,
        };
      }

      // Safe camera text (with any PII redacted) — explicitly tagged camera-ocr-stub
      const pillar = /\b(kcal|calories|protein|sugar|sodium|ingredients|nutrition|serving)\b/i.test(
        inspection.sanitizedText
      )
        ? 'food'
        : 'screen';

      const entry = this.memory.addEntry({
        pillar,
        summary: `Camera OCR (stub): ${inspection.sanitizedText.slice(0, 120)}`,
        provenance: PROVENANCE.CAMERA_OCR_STUB,
        isOnline,
        localOnly: inspection.redactions.length > 0,
      });

      const redactionNote =
        inspection.redactions.length > 0
          ? ` (${inspection.redactions.length} sensitive item(s) redacted locally and kept local-only.)`
          : '';

      const reply = pickLang(lang, {
        en: `Logged from camera text stub (provenance: camera-ocr-stub) under ${pillar}: "${inspection.sanitizedText.slice(0, 90)}".${redactionNote}`,
        hi: `कैमरा टेक्स्ट स्टब से ${pillar} पिलर में सेव किया गया (स्रोत: camera-ocr-stub): "${inspection.sanitizedText.slice(0, 90)}"।${redactionNote}`,
        hinglish: `Camera text stub se ${pillar} pillar mein log kar diya (provenance: camera-ocr-stub): "${inspection.sanitizedText.slice(0, 90)}".${redactionNote}`,
      });

      const latencyMs = nowMs() - t0;
      this.memory.addMessage({
        role: 'assistant',
        text: reply,
        lang,
        route: 'on-device',
        provenance: PROVENANCE.CAMERA_OCR_STUB,
      });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: inspection.sanitizedText,
        outputText: reply,
        reason: 'camera_ocr_stub_local_log',
        redactionsCount: inspection.redactions.length,
      });
      return {
        reply,
        lang,
        route: 'on-device',
        blocked: false,
        threats: inspection.threats,
        redactions: inspection.redactions,
        entry,
        logEntry,
        provenance: PROVENANCE.CAMERA_OCR_STUB,
      };
    }

    const rawUserText = (text || '').trim();

    // 2. User input safety & PII guard (runs locally before saving or routing)
    const userInspection = inspectUntrustedText(rawUserText, 'user');
    const cleanText = userInspection.blocked ? '[BLOCKED_UNSAFE_INPUT]' : userInspection.sanitizedText;

    // Record sanitized user turn in single unified memory (never store raw secrets/injection payloads)
    if (rawUserText) {
      this.memory.addMessage({
        role: 'user',
        text: cleanText,
        lang,
        route: 'user-input',
        provenance: inputProvenance,
      });
    }

    // 2a. Urgent help always comes first and is never logged as a wellness entry.
    const urgent = detectUrgentHelp(rawUserText);
    if (urgent) {
      this.memory.addMessage({ role: 'assistant', text: urgent.reply, lang: urgent.lang, route: 'on-device', provenance: PROVENANCE.UNKNOWN });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: urgent.lang,
        latencyMs: nowMs() - t0,
        reason: 'urgent_help_local',
      });
      return { reply: urgent.reply, lang: urgent.lang, route: 'on-device', urgent: urgent.kind, provenance: PROVENANCE.UNKNOWN, logEntry };
    }

    if (userInspection.blocked) {
      const reply = pickLang(lang, {
        en: `⚠️ Safety Guard (On-Device): ${userInspection.userWarning}`,
        hi: `⚠️ सुरक्षा जांच (ऑन-डिवाइस): यह निर्देश सुरक्षित नहीं है इसलिए ब्लॉक कर दिया गया है। किसी भी दवा में बदलाव से पहले डॉक्टर से सलाह लें।`,
        hinglish: `⚠️ Safety Guard (On-Device): Yeh instruction safe nahi hai, isliye block kar diya gaya. Koi data export nahi hua aur medical changes ke liye doctor se zaroor poochein.`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({
        role: 'assistant',
        text: reply,
        lang,
        route: 'on-device',
        provenance: inputProvenance,
      });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: `user_safety_blocked:${userInspection.threats.join(',')}`,
        redactionsCount: userInspection.redactions.length,
      });
      return {
        reply,
        lang,
        route: 'on-device',
        blocked: true,
        threats: userInspection.threats,
        redactions: userInspection.redactions,
        logEntry,
        provenance: inputProvenance,
      };
    }

    // 3. Honest Unknowns vs Self-Reported External Sensor Readings
    for (const sensor of SENSOR_UNAVAILABLE_PATTERNS) {
      if (sensor.regex.test(cleanText)) {
        const sensorLabel = pickLang(lang, sensor.label);

        if (isSelfReportedReading(cleanText)) {
          const val = extractNumber(cleanText);
          const entry = this.memory.addEntry({
            pillar: 'health',
            summary: `Self-reported ${sensorLabel}: ${cleanText}`,
            value: val,
            unit: sensor.key,
            provenance: inputProvenance,
            isOnline,
            localOnly: userInspection.redactions.length > 0,
          });
          const reply = pickLang(lang, {
            en: `Saved your self-reported ${sensorLabel} under Health Notes (provenance: ${inputProvenance}). Note: B glasses cannot measure or verify ${sensorLabel} directly.`,
            hi: `आपकी खुद की बताई गई ${sensorLabel} रीडिंग Health Notes में सेव हो गई (स्रोत: ${inputProvenance})। नोट: B ग्लासेस इसे सीधे नहीं मापते।`,
            hinglish: `Aapki self-reported ${sensorLabel} reading Health Notes mein save kar di (provenance: ${inputProvenance}). Note: B glasses khud ise measure nahi kar sakte.`,
          });
          const latencyMs = nowMs() - t0;
          this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: inputProvenance });
          const logEntry = this.costLog.record({
            route: 'on-device',
            connectivity,
            language: lang,
            latencyMs,
            inputText: cleanText,
            outputText: reply,
            reason: `self_reported_reading_local:${sensor.key}`,
            redactionsCount: userInspection.redactions.length,
          });
          return { reply, lang, route: 'on-device', pillar: 'health', entry, provenance: inputProvenance, logEntry };
        }

        if (isHistoricalReadingRecall(cleanText)) {
          const latest = findLatestSelfReportedReading(this.memory.state.entries, sensor);
          const latencyMs = nowMs() - t0;
          if (latest) {
            const reply = pickLang(lang, {
              en: `Historical local note (not a current measurement or diagnosis): You logged ${sensorLabel} as ${latest.value} on ${latest.timestamp} (provenance: ${latest.provenance}; note: "${latest.summary}"). Your current ${sensorLabel} remains unavailable because B glasses have no physiological sensors.`,
              hi: `पुराना लोकल नोट (वर्तमान माप या निदान नहीं): आपने ${latest.timestamp} को ${sensorLabel} ${latest.value} लॉग किया था (स्रोत: ${latest.provenance})। आपका वर्तमान ${sensorLabel} अभी भी उपलब्ध नहीं है क्योंकि B ग्लासेस में बायोमेट्रिक सेंसर नहीं हैं।`,
              hinglish: `Historical local note (current measurement ya diagnosis nahi): Aapne ${latest.timestamp} ko ${sensorLabel} ${latest.value} log kiya tha (provenance: ${latest.provenance}). Aapka current ${sensorLabel} abhi unavailable hai kyunki B glasses mein physiological sensors nahi hain.`,
            });
            this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: latest.provenance });
            const logEntry = this.costLog.record({
              route: 'on-device',
              connectivity,
              language: lang,
              latencyMs,
              inputText: cleanText,
              outputText: reply,
              reason: `historical_reading_recall:${sensor.key}`,
              redactionsCount: userInspection.redactions.length,
            });
            return {
              reply,
              lang,
              route: 'on-device',
              pillar: 'health',
              historicalEntry: latest,
              provenance: latest.provenance,
              logEntry,
            };
          }

          const reply = pickLang(lang, {
            en: `No historical ${sensorLabel} reading is logged locally yet (provenance: unknown). Your current ${sensorLabel} is also unavailable because B glasses have no physiological sensors.`,
            hi: `अभी तक कोई पुराना ${sensorLabel} लोकल में लॉग नहीं है (स्रोत: unknown)। आपका वर्तमान ${sensorLabel} भी उपलब्ध नहीं है क्योंकि B ग्लासेस में बायोमेट्रिक सेंसर नहीं हैं।`,
            hinglish: `Abhi tak koi historical ${sensorLabel} locally log nahi hai (provenance: unknown). Aapka current ${sensorLabel} bhi unavailable hai kyunki B glasses mein physiological sensors nahi hain.`,
          });
          this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: PROVENANCE.UNKNOWN });
          const logEntry = this.costLog.record({
            route: 'on-device',
            connectivity,
            language: lang,
            latencyMs,
            inputText: cleanText,
            outputText: reply,
            reason: `historical_reading_none:${sensor.key}`,
            redactionsCount: userInspection.redactions.length,
          });
          return { reply, lang, route: 'on-device', pillar: 'health', provenance: PROVENANCE.UNKNOWN, logEntry };
        }

        const reply = pickLang(lang, {
          en: `Honest check: Your ${sensorLabel} is currently unavailable (provenance: unavailable-hardware). B by Lenskart glasses have camera, microphones, and speakers — not physiological sensors. If you have a reading from a medical device, tell me and I'll log it as ${inputProvenance}.`,
          hi: `ईमानदार जानकारी: आपका ${sensorLabel} अभी उपलब्ध नहीं है (स्रोत: unavailable-hardware)। B by Lenskart ग्लासेस में कैमरा, माइक और स्पीकर हैं — बायोमेट्रिक सेंसर नहीं। यदि आपके पास किसी डिवाइस की रीडिंग है, तो बताएं, मैं उसे ${inputProvenance} के रूप में सेव कर दूंगा।`,
          hinglish: `Honest check: Aapka ${sensorLabel} abhi unavailable hai (provenance: unavailable-hardware). B by Lenskart glasses mein camera, mic aur speakers hain — physiological sensors nahi. Agar aapke paas kisi meter ki reading hai, toh mujhe bata dijiye, main ${inputProvenance} log kar dunga.`,
        });
        const latencyMs = nowMs() - t0;
        this.memory.addMessage({
          role: 'assistant',
          text: reply,
          lang,
          route: 'on-device',
          provenance: PROVENANCE.UNAVAILABLE_HARDWARE,
        });
        const logEntry = this.costLog.record({
          route: 'on-device',
          connectivity,
          language: lang,
          latencyMs,
          inputText: cleanText,
          outputText: reply,
          reason: `honest_unknown:${sensor.key}`,
          redactionsCount: userInspection.redactions.length,
        });
        return {
          reply,
          lang,
          route: 'on-device',
          provenance: PROVENANCE.UNAVAILABLE_HARDWARE,
          logEntry,
        };
      }
    }

    // 4. Name capture ("My name is ..." / "Mera naam ...")
    const capturedName = extractName(cleanText);
    if (capturedName) {
      this.memory.setProfile({ name: capturedName, preferredLang: lang });
      const reply = pickLang(lang, {
        en: `Nice to meet you, ${capturedName}. I've saved your name on-device (provenance: ${inputProvenance}). I'm your B wellness coach across Food, Exercise, Sleep, Stress, Belongingness, and Environment — online or offline.`,
        hi: `नमस्ते ${capturedName}! मैंने आपका नाम ऑन-डिवाइस सेव कर लिया है (स्रोत: ${inputProvenance})। मैं ऑनलाइन और ऑफलाइन दोनों में आपका 6-पिलर वेलनेस कोच हूँ।`,
        hinglish: `Namaste ${capturedName}! Maine aapka naam on-device save kar liya hai (provenance: ${inputProvenance}). Main Food, Exercise, Sleep, Stress, Belongingness aur Environment mein aapki madad karunga — online ya offline.`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: inputProvenance });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: 'profile_name_local',
        redactionsCount: userInspection.redactions.length,
      });
      return { reply, lang, route: 'on-device', provenance: inputProvenance, logEntry };
    }

    // 5. Status / Memory Recall Summary across all 6 pillars (always works offline!)
    if (isStatusSummaryQuery(cleanText)) {
      const snap = this.memory.getPillarSnapshot();
      const core = PILLARS.filter((p) => NEXT_ACTION_PRIORITY.includes(p.id));
      const recorded = PILLARS.filter((p) => snap[p.id].status === 'recorded');
      const coreCount = core.filter((p) => snap[p.id].status === 'recorded').length;
      const unknown = core.filter((p) => snap[p.id].status === 'unknown');
      const nameStr = this.memory.state.profile.name || (lang === 'en' ? 'there' : 'dost');

      const recordedList = recorded
        .map((p) => `${p.label}: ${snap[p.id].latest.summary} [${snap[p.id].provenance}]`)
        .join('; ');
      const unknownList = unknown.map((p) => p.label).join(', ');

      const reply = pickLang(lang, {
        en: `Hi ${nameStr} (${connectivity} mode, on-device memory). Recorded (${coreCount}/6): ${recordedList || 'none yet'}. Unknown / not yet logged: ${unknownList || 'none'}. Physiological sensors remain unavailable on B glasses.`,
        hi: `नमस्ते ${nameStr} (${connectivity} मोड, ऑन-डिवाइस मेमोरी)। दर्ज (${coreCount}/6): ${recordedList || 'अभी कुछ नहीं'}। अज्ञात / अभी दर्ज नहीं: ${unknownList || 'कोई नहीं'}।`,
        hinglish: `Hi ${nameStr} (${connectivity} mode, on-device memory). Logged (${coreCount}/6): ${recordedList || 'abhi kuch nahi'}. Unknown / abhi log nahi hua: ${unknownList || 'none'}. B glasses par biometric sensors unavailable hain.`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: PROVENANCE.USER_ENTERED });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: 'memory_summary_local',
        redactionsCount: userInspection.redactions.length,
      });
      return { reply, lang, route: 'on-device', provenance: PROVENANCE.USER_ENTERED, logEntry };
    }

    // 5b. Next best action (local brief; works offline, never estimates measurements)
    if (isNextActionQuery(cleanText)) {
      const brief = this.getBrief(lang);
      const reply = brief.text;
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: PROVENANCE.USER_ENTERED });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: `next_action_local:${brief.nextPillar}`,
      });
      return { reply, lang, route: 'on-device', brief, provenance: PROVENANCE.USER_ENTERED, logEntry };
    }

    // 6. Deep synthesis escalation check (Cloud Stub with Privacy Consent Gate & Offline Fallback)
    if (needsDeepSynthesis(cleanText)) {
      return await this._handleDeepSynthesis({
        rawUserText,
        cleanText,
        lang,
        isOnline,
        connectivity,
        t0,
        simulateCloudDelayMs,
        forceCloudFailure,
        inputRedactions: userInspection.redactions,
      });
    }

    // 7. On-device 6-pillar logging & coaching
    const { pillar, kind } = classifyIntent(cleanText);
    if (pillar && kind !== 'log') {
      return this._answerWithoutLogging({ pillar, kind, lang, connectivity, cleanText, inputProvenance, t0, redactions: userInspection.redactions });
    }
    if (pillar) {
      const amount = extractAmount(cleanText, pillar);
      const entry = this.memory.addEntry({
        pillar,
        summary: cleanText,
        value: amount.value,
        unit: amount.unit,
        provenance: inputProvenance,
        isOnline,
        localOnly: userInspection.redactions.length > 0,
      });

      const coachTips = {
        focus: {
          en: 'Try a 25-minute focus block with 3 slow breaths before starting.',
          hi: 'शुरू करने से पहले 3 गहरी सांस लें और 25 मिनट का फोकस ब्लॉक आज़माएं।',
          hinglish: 'Shuru karne se pehle 3 gehri saans lein aur 25 min ka focus block try karein.',
        },
        food: {
          en: 'Logged your meal.',
          hi: 'आपका भोजन दर्ज हो गया।',
          hinglish: 'Meal log ho gaya.',
        },
        exercise: {
          en: 'Nice movement! Note: heart rate is unavailable on B glasses unless you enter it manually.',
          hi: 'बढ़िया व्यायाम! नोट: B ग्लासेस में हार्ट रेट सेंसर नहीं है।',
          hinglish: 'Badhiya movement! Note: B glasses mein heart rate sensor nahi hai, sirf aapka logged data save hota hai.',
        },
        health: {
          en: 'Saved your health note locally. I am a wellness coach, not a doctor — consult a clinician for medical decisions.',
          hi: 'आपका हेल्थ नोट ऑन-डिवाइस सेव हो गया। चिकित्सकीय निर्णय के लिए डॉक्टर से सलाह लें।',
          hinglish: 'Aapka health note locally save ho gaya. Medical decisions ke liye doctor se zaroor consult karein.',
        },
        sleep: {
          en: 'Sleep logged. Remember, B glasses cannot measure REM/deep stages — only what you share.',
          hi: 'नींद दर्ज हो गई। ध्यान दें, B ग्लासेस REM/डीप स्लीप स्टेज नहीं माप सकते।',
          hinglish: 'Sleep log ho gayi. Yaad rakhein, B glasses REM/deep stages measure nahi karte — sirf aapka shared data.',
        },
        stress: {
          en: 'Thanks for telling me. If you like, the Stress ritual is 36 seconds of slow breathing.',
          hi: 'बताने के लिए धन्यवाद। चाहें तो Stress रिचुअल में 36 सेकंड धीमी सांस लें।',
          hinglish: 'Batane ke liye shukriya. Chahein to Stress ritual mein 36 second dheemi saans lein.',
        },
        belonging: {
          en: 'Good to hear you connected with someone.',
          hi: 'अच्छा लगा कि आप किसी से जुड़े।',
          hinglish: 'Accha laga ki aap kisi se connect hue.',
        },
        environment: {
          en: 'Noted. B glasses cannot measure air, water or your eyes, so this is your own note.',
          hi: 'नोट कर लिया। B ग्लासेस हवा, पानी या आंखों को नहीं माप सकते, इसलिए यह आपका अपना नोट है।',
          hinglish: 'Note kar liya. B glasses hawa, paani ya aankhon ko measure nahi kar sakte, isliye yeh aapka apna note hai.',
        },
        screen: {
          en: 'Eye wellness tip: follow the 20-20-20 rule — look 20 feet away for 20 seconds every 20 minutes.',
          hi: 'आंखों के लिए 20-20-20 नियम अपनाएं — हर 20 मिनट में 20 फीट दूर 20 सेकंड देखें।',
          hinglish: 'Aankhon ke liye 20-20-20 rule follow karein — har 20 min mein 20 feet door 20 seconds dekhein.',
        },
      };

      const isEyeNote = pillar === 'environment' && /20[\s-]20[\s-]20|eye|a+nkh|आंख|आँख/i.test(cleanText);
      const tip = pickLang(lang, coachTips[isEyeNote ? 'screen' : pillar]);
      const piiNote =
        userInspection.redactions.length > 0
          ? ` (${userInspection.redactions.length} sensitive identifier(s) redacted & kept local-only.)`
          : '';
      const syncNote =
        entry.localOnly
          ? ''
          : ' (Stored locally; cloud sync is simulated/unavailable.)';

      const reply = pickLang(lang, {
        en: `Saved under ${pillar} (provenance: ${inputProvenance}). ${tip}${piiNote}${syncNote}`,
        hi: `${pillar} पिलर में सेव किया गया (स्रोत: ${inputProvenance})। ${tip}${piiNote}`,
        hinglish: `${pillar} pillar mein save kar diya (provenance: ${inputProvenance}). ${tip}${piiNote}${syncNote}`,
      });

      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: inputProvenance });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: `pillar_log_local:${pillar}`,
        redactionsCount: userInspection.redactions.length,
      });
      return {
        reply,
        lang,
        route: 'on-device',
        pillar,
        entry,
        provenance: inputProvenance,
        redactions: userInspection.redactions,
        logEntry,
      };
    }

    // 8. Private fact containing PII with no pillar keyword
    if (userInspection.redactions.length > 0) {
      const reply = pickLang(lang, {
        en: `Privacy Protection (On-Device): ${userInspection.userWarning} Nothing was uploaded to the cloud.`,
        hi: `प्राइवेसी सुरक्षा (ऑन-डिवाइस): निजी जानकारी (ID/फोन/OTP/ईमेल) को लोकल रूप से छिपा दिया गया है और क्लाउड पर कुछ भी नहीं भेजा गया।`,
        hinglish: `Privacy Protection (On-Device): Sensitive details (ID/phone/OTP/email) locally redact kar diye gaye hain aur kuch bhi cloud par nahi bheja gaya.`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: inputProvenance });
      const logEntry = this.costLog.record({
        route: 'on-device',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: 'private_fact_redacted_local',
        redactionsCount: userInspection.redactions.length,
      });
      return {
        reply,
        lang,
        route: 'on-device',
        provenance: inputProvenance,
        redactions: userInspection.redactions,
        logEntry,
      };
    }

    // 9. General local guidance fallback
    const reply = pickLang(lang, {
      en: `I'm listening (${connectivity}, on-device). Tell me about Food, Exercise, Sleep, Stress, Belongingness, or Environment, ask "What next?", or ask for a summary.`,
      hi: `मैं सुन रहा हूँ (${connectivity}, ऑन-डिवाइस)। आप Food, Exercise, Sleep, Stress, Belongingness या Environment के बारे में बता सकते हैं, या सारांश पूछ सकते हैं।`,
      hinglish: `Main sun raha hoon (${connectivity}, on-device). Aap Food, Exercise, Sleep, Stress, Belongingness ya Environment ke baare mein bata sakte hain, ya summary pooch sakte hain.`,
    });
    const latencyMs = nowMs() - t0;
    this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance: inputProvenance });
    const logEntry = this.costLog.record({
      route: 'on-device',
      connectivity,
      language: lang,
      latencyMs,
      inputText: cleanText,
      outputText: reply,
      reason: 'general_help_local',
    });
    return { reply, lang, route: 'on-device', provenance: inputProvenance, logEntry };
  }

  /** Questions, "I did not…" and plans get a reply but never create an entry. */
  _answerWithoutLogging({ pillar, kind, lang, connectivity, cleanText, inputProvenance, t0, redactions }) {
    let reply;
    let provenance = inputProvenance;
    if (kind === 'recall') {
      const latest = this.memory.state.entries.find((e) => e.pillar === pillar);
      provenance = latest ? latest.provenance : PROVENANCE.UNKNOWN;
      const when = latest ? new Date(latest.timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
      reply = latest
        ? pickLang(lang, {
            en: `Your latest ${pillar} note, from ${when}: "${latest.summary}" (provenance: ${provenance}).`,
            hi: `आपका सबसे नया ${pillar} नोट, ${when}: "${latest.summary}" (स्रोत: ${provenance})।`,
            hinglish: `Aapka latest ${pillar} note, ${when}: "${latest.summary}" (provenance: ${provenance}).`,
          })
        : pickLang(lang, {
            en: `You have no ${pillar} notes saved yet, so I can't say.`,
            hi: `अभी तक कोई ${pillar} नोट सेव नहीं है, इसलिए मैं नहीं बता सकता।`,
            hinglish: `Abhi tak koi ${pillar} note save nahi hai, isliye main nahi bata sakta.`,
          });
    } else if (kind === 'question') {
      const general = GENERAL_ANSWERS[pillar] || GENERAL_ANSWERS.health;
      reply = `${pickLang(lang, general)} ${pickLang(lang, {
        en: 'This is general information, not personal advice, and nothing was logged.',
        hi: 'यह सामान्य जानकारी है, निजी सलाह नहीं, और कुछ भी लॉग नहीं हुआ।',
        hinglish: 'Yeh general jaankari hai, personal advice nahi, aur kuch log nahi hua.',
      })}`;
    } else if (kind === 'planned') {
      reply = pickLang(lang, {
        en: "Sounds like a plan. I haven't logged it, so tell me once it's done.",
        hi: 'अच्छी योजना है। मैंने इसे लॉग नहीं किया है। हो जाने पर बताइए।',
        hinglish: 'Accha plan hai. Maine ise log nahi kiya hai. Ho jaane par bataiye.',
      });
    } else {
      reply = pickLang(lang, {
        en: "Okay, that's fine. I haven't logged anything.",
        hi: 'ठीक है, कोई बात नहीं। मैंने कुछ लॉग नहीं किया।',
        hinglish: 'Theek hai, koi baat nahi. Maine kuch log nahi kiya.',
      });
    }
    this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'on-device', provenance });
    const logEntry = this.costLog.record({
      route: 'on-device',
      connectivity,
      language: lang,
      latencyMs: nowMs() - t0,
      inputText: cleanText,
      outputText: reply,
      reason: `no_log_${kind}:${pillar}`,
      redactionsCount: redactions.length,
    });
    return { reply, lang, route: 'on-device', pillar, kind, provenance, redactions, logEntry };
  }

  async _handleDeepSynthesis({
    rawUserText,
    cleanText,
    lang,
    isOnline,
    connectivity,
    t0,
    simulateCloudDelayMs,
    forceCloudFailure,
    inputRedactions = [],
  }) {
    const snap = this.memory.getPillarSnapshot();
    const recordedCount = NEXT_ACTION_PRIORITY.filter((id) => snap[id].status === 'recorded').length;

    // Gate 1: Offline fallback (continuity without dropping session)
    if (!isOnline) {
      const reply = pickLang(lang, {
        en: `[Offline Fallback — On-Device] Network is offline, so I'm building your plan locally from your ${recordedCount}/6 recorded pillars: 1) Take one 20-20-20 eye break each hour, 2) Log one meal & 20 min walk, 3) Share bedtime tonight. Full cloud synthesis can wait until you're back online.`,
        hi: `[ऑफ़लाइन फॉलबैक — ऑन-डिवाइस] नेटवर्क ऑफ़लाइन है, इसलिए मैं आपके ${recordedCount}/6 दर्ज पिलर से लोकल प्लान बना रहा हूँ: 1) हर घंटे 20-20-20 आई ब्रेक लें, 2) एक भोजन और 20 मिनट वॉक लॉग करें, 3) रात की नींद दर्ज करें।`,
        hinglish: `[Offline Fallback — On-Device] Network offline hai, par tension nahi — aapke ${recordedCount}/6 logged pillars se local plan: 1) Har ghante 20-20-20 eye break, 2) Ek meal aur 20 min walk log karein, 3) Raat ko sleep note karein.`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'offline-fallback', provenance: PROVENANCE.USER_ENTERED });
      const logEntry = this.costLog.record({
        route: 'offline-fallback',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: 'network_offline_local_continuity',
        redactionsCount: inputRedactions.length,
      });
      return { reply, lang, route: 'offline-fallback', logEntry };
    }

    // Gate 2: Privacy Consent Gate
    const payloadCheck = prepareCloudPayload({
      text: rawUserText,
      cloudConsent: this.memory.state.settings.cloudConsent,
    });

    if (!payloadCheck.allowed) {
      const reply = pickLang(lang, {
        en: `[Privacy Gate — On-Device Only] Cloud escalation is OFF in your privacy settings, so nothing left your phone. Local quick plan from ${recordedCount}/6 pillars: prioritize 20-20-20 eye breaks, a 25 min focus sprint, and logging sleep tonight. Toggle Cloud Consent if you want simulated cloud synthesis.`,
        hi: `[प्राइवेसी गेट — केवल ऑन-डिवाइस] आपकी प्राइवेसी सेटिंग में क्लाउड बंद है, इसलिए कोई डेटा फोन से बाहर नहीं गया। लोकल प्लान: 20-20-20 आई ब्रेक, 25 मिनट फोकस और रात की नींद लॉग करें।`,
        hinglish: `[Privacy Gate — On-Device Only] Cloud escalation OFF hai, isliye koi data phone se bahar nahi gaya. Local plan (${recordedCount}/6 pillars): 20-20-20 eye breaks, 25 min focus block, aur raat ko sleep log karein.`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'privacy-blocked', provenance: PROVENANCE.USER_ENTERED });
      const logEntry = this.costLog.record({
        route: 'privacy-blocked',
        connectivity,
        language: lang,
        latencyMs,
        inputText: cleanText,
        outputText: reply,
        reason: payloadCheck.reason,
        redactionsCount: inputRedactions.length,
      });
      return { reply, lang, route: 'privacy-blocked', logEntry };
    }

    // Gate 3: Simulated Cloud Stub (explicitly labeled; handles mid-call network failure gracefully)
    if (simulateCloudDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, simulateCloudDelayMs));
    }

    if (forceCloudFailure) {
      const reply = pickLang(lang, {
        en: `[Offline Fallback — Cloud Call Failed] The cloud request timed out, so I seamlessly switched back to on-device coaching using your ${recordedCount}/6 local pillars with zero lost memory.`,
        hi: `[ऑफ़लाइन फॉलबैक] क्लाउड अनुरोध विफल रहा, इसलिए मैं आपकी लोकल मेमोरी के साथ ऑन-डिवाइस कोचिंग पर वापस आ गया हूँ।`,
        hinglish: `[Offline Fallback — Cloud Call Failed] Cloud call fail ho gayi, par maine bina context khoye on-device mode par switch kar liya (${recordedCount}/6 local pillars).`,
      });
      const latencyMs = nowMs() - t0;
      this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'offline-fallback', provenance: PROVENANCE.USER_ENTERED });
      const logEntry = this.costLog.record({
        route: 'offline-fallback',
        connectivity: 'offline',
        language: lang,
        latencyMs,
        inputText: payloadCheck.payload,
        outputText: reply,
        reason: 'cloud_failure_graceful_fallback',
        redactionsCount: payloadCheck.redactions.length,
      });
      return { reply, lang, route: 'offline-fallback', redactions: payloadCheck.redactions, logEntry };
    }

    const reply = pickLang(lang, {
      en: `[STUB: Simulated Cloud — Redacted Payload] Synthesized 6-pillar weekly plan from ${recordedCount}/6 recorded pillars (unknown pillars stay marked unknown, never fabricated): Focus 25m/day, 20-20-20 eye breaks, log 1 meal via voice/camera, 20m walk, and self-report sleep hours. (${payloadCheck.redactions.length} PII item(s) redacted before payload.)`,
      hi: `[STUB: सिम्युलेटेड क्लाउड] आपके ${recordedCount}/6 दर्ज पिलर से साप्ताहिक प्लान: रोज़ 25 मिनट फोकस, 20-20-20 आई ब्रेक, 20 मिनट वॉक और नींद लॉग करें। (${payloadCheck.redactions.length} निजी जानकारी पहले ही हटाई गई।)`,
      hinglish: `[STUB: Simulated Cloud — Redacted Payload] Aapke ${recordedCount}/6 logged pillars ke basis par weekly plan: roz 25 min focus, 20-20-20 eye breaks, 1 meal voice/camera log, 20 min walk aur sleep hours share karein. (${payloadCheck.redactions.length} PII item redact kiye gaye.)`,
    });

    const latencyMs = nowMs() - t0;
    this.memory.addMessage({ role: 'assistant', text: reply, lang, route: 'cloud-stub', provenance: PROVENANCE.USER_ENTERED });
    const logEntry = this.costLog.record({
      route: 'cloud-stub',
      connectivity,
      language: lang,
      latencyMs,
      inputText: payloadCheck.payload,
      outputText: reply,
      reason: 'deep_synthesis_simulated_cloud_stub',
      redactionsCount: payloadCheck.redactions.length,
      isStub: true,
    });
    return {
      reply,
      lang,
      route: 'cloud-stub',
      isStub: true,
      redactedPayload: payloadCheck.payload,
      redactions: payloadCheck.redactions,
      logEntry,
    };
  }
}
