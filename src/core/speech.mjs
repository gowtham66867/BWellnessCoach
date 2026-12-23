/**
 * Speech UX formatting, local-only TTS selection, per-session mic consent gate,
 * and cancel/serialization controller.
 *
 * Privacy & Honesty Design:
 * - Browser SpeechRecognition can send microphone audio to a browser/provider web
 *   service by default (MDN). Therefore mic recognition defaults OFF, requires a
 *   per-session opt-in before any recognizer is instantiated/started, and never
 *   infers on-device recognition from connectivity or API presence.
 * - Browser speechSynthesis uses ONLY a browser-reported `localService === true`
 *   voice by default; if none is reported, it falls back to text-only so personal
 *   text is not sent to a network voice. (Reliance on `localService` is browser-
 *   reported metadata and has not been independently verified on physical devices.)
 * - Technical provenance & routing tags stay visible in UI but are not spoken aloud.
 */

import { speechLocaleFor } from './language.mjs';

/**
 * Strip technical provenance jargon, bracketed routing prefixes, and noisy symbols
 * from text before speaking aloud. The original technical string stays visible in UI.
 * @param {string} rawText
 * @returns {string}
 */
export function formatForSpeech(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  return rawText
    .replace(/\[[^\]]*(?:STUB|Offline Fallback|Privacy Gate|BLOCKED_|REDACTED_)[^\]]*\]/gi, '')
    .replace(/\(\s*(?:provenance|स्रोत)\s*:[^)]*\)/gi, '')
    .replace(/\(\s*(?:Stored locally;[^)]*|Queued locally[^)]*|\d+\s+sensitive identifier\(s\)[^)]*)\)/gi, '')
    .replace(/^(?:Saved under [a-z]+\s*|Logged from [^:]+:\s*|[a-z]+ पिलर में सेव किया गया\s*|[a-z]+ pillar mein save kar diya\s*)[.।]?\s*/i, '')
    .replace(/\[\s*(?:voice-logged|user-entered|camera-ocr-stub|app-timer|unavailable-hardware|unknown)\s*\]/gi, '')
    .replace(/\bcamera-ocr-stub\b/gi, 'camera text demo')
    .replace(/\bunavailable-hardware\b/gi, 'not available on these glasses')
    .replace(/\bvoice-logged\b/gi, 'voice logged')
    .replace(/\buser-entered\b/gi, 'your entry')
    .replace(/\b(\d+)\s*\/\s*(\d+)\b/g, '$1 of $2')
    .replace(/[⚠️🌿🎙️📷🧭📊🩺🗂️🔊🔇⏹●]/g, '')
    .replace(/\s+([.,।!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Select a browser-reported localService voice matching target locale if possible.
 * Returns null if no voice reports `localService === true` (never falls back to
 * a network voice for personal text).
 */
// Female voices found on iPhone, Mac, Android and Windows, best first.
export const HINDI_FEMALE_VOICES = Object.freeze(['lekha', 'kalpana', 'swara', 'kiyara']);
export const FEMALE_VOICE_ORDER = Object.freeze([
  'isha', 'veena', 'neerja', 'heera', 'kalpana', 'swara', 'lekha', 'samantha', 'karen', 'tessa', 'moira', 'serena',
  'fiona', 'victoria', 'allison', 'ava', 'susan', 'zira', 'female',
]);

export function selectLocalTtsVoice(synth, targetLocale = 'en-IN') {
  if (!synth || typeof synth.getVoices !== 'function') return null;
  let voices;
  try {
    voices = synth.getVoices() || [];
  } catch {
    return null;
  }
  const localVoices = voices.filter((v) => v && v.localService === true);
  if (localVoices.length === 0) return null;

  const targetLower = String(targetLocale || '').toLowerCase();
  const langPrefix = targetLower.split('-')[0];

  // One consistent female voice, close to the recorded Fola clip.
  // Indian voices first, then other female voices, then anything local.
  const nameOf = (v) => String(v.name || '').toLowerCase();
  const better = (v) => /enhanced|premium|siri|natural|neural/i.test(v.name || '');
  // Hindi script needs a Hindi voice, so Hindi female voices go first for Hindi.
  const order = langPrefix === 'hi' ? [...HINDI_FEMALE_VOICES, ...FEMALE_VOICE_ORDER] : FEMALE_VOICE_ORDER;
  for (const want of order) {
    const hit = localVoices.filter((v) => nameOf(v).includes(want));
    const pick = hit.find((v) => better(v)) || hit[0];
    if (pick) return pick;
  }
  return (
    localVoices.find((v) => better(v) && String(v.lang || '').toLowerCase().startsWith(langPrefix)) ||
    localVoices.find((v) => String(v.lang || '').toLowerCase() === targetLower) ||
    localVoices.find((v) => String(v.lang || '').toLowerCase().startsWith(langPrefix)) ||
    localVoices[0]
  );
}

/**
 * Serialized speech & audio playback controller.
 */
export class SpeechController {
  constructor({
    synth = typeof window !== 'undefined' ? window.speechSynthesis : null,
    createUtterance = (text) => new SpeechSynthesisUtterance(text),
    createAudio = (url) => new Audio(url),
    onStateChange = () => {},
  } = {}) {
    this.synth = synth;
    this.createUtterance = createUtterance;
    this.createAudio = createAudio;
    this.onStateChange = onStateChange;

    this.muted = false;
    this.activeAudio = null;
    this.generation = 0;
    this.isSpeaking = false;
    this.activeLabel = null;
  }

  _notify() {
    this.onStateChange({
      isSpeaking: this.isSpeaking,
      muted: this.muted,
      activeLabel: this.activeLabel,
    });
  }

  stopAll() {
    this.generation += 1;
    if (this.synth && typeof this.synth.cancel === 'function') {
      try {
        this.synth.cancel();
      } catch {
        // Ignore browser cancel errors
      }
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore audio pause errors
      }
      this.activeAudio = null;
    }
    this.isSpeaking = false;
    this.activeLabel = null;
    this._notify();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAll();
    } else {
      this._notify();
    }
  }

  /**
   * Speak a coach reply ONLY if a browser-reported `localService === true` voice
   * is available; otherwise fall back to text-only without sending personal text
   * to a network voice.
   */
  speakText(rawText, lang = 'en') {
    if (this.muted) return { spoken: false, reason: 'muted', cleanedText: '' };
    if (!this.synth || typeof this.synth.speak !== 'function') {
      return { spoken: false, reason: 'tts_unavailable', cleanedText: '' };
    }

    const cleanedText = formatForSpeech(rawText);
    if (!cleanedText) return { spoken: false, reason: 'empty', cleanedText: '' };

    const targetLocale = speechLocaleFor(lang);
    const localVoice = selectLocalTtsVoice(this.synth, targetLocale);
    if (!localVoice) {
      return { spoken: false, reason: 'no_local_voice', cleanedText };
    }

    this.stopAll();
    const myGen = this.generation;

    const utter = this.createUtterance(cleanedText);
    utter.voice = localVoice;
    utter.lang = localVoice.lang || targetLocale;
    utter.rate = 1.0;

    utter.onstart = () => {
      if (this.generation !== myGen) return;
      this.isSpeaking = true;
      this.activeLabel = `Browser-reported localService voice (${localVoice.name || localVoice.lang || 'unverified'})`;
      this._notify();
    };
    utter.onend = () => {
      if (this.generation !== myGen) return;
      this.isSpeaking = false;
      this.activeLabel = null;
      this._notify();
    };
    utter.onerror = () => {
      if (this.generation !== myGen) return;
      this.isSpeaking = false;
      this.activeLabel = null;
      this._notify();
    };

    try {
      this.isSpeaking = true;
      this.activeLabel = `Browser-reported localService voice (${localVoice.name || localVoice.lang || 'unverified'})`;
      this._notify();
      this.synth.speak(utter);
      return { spoken: true, cleanedText, voiceName: localVoice.name || null, generation: myGen };
    } catch {
      this.isSpeaking = false;
      this.activeLabel = null;
      this._notify();
      return { spoken: false, reason: 'speak_failed', cleanedText };
    }
  }

  /**
   * Play a prerecorded or allowlisted audio URL cleanly without overlapping TTS.
   */
  _packAudio() {
    this.packAudio ||= this.createAudio('');
    return this.packAudio;
  }

  /** Start a silent sound from a tap so iPhone lets later clips play. */
  unlock() {
    try {
      const wav = new Uint8Array(46);
      const v = new DataView(wav.buffer);
      [...'RIFF'].forEach((c, i) => v.setUint8(i, c.charCodeAt(0)));
      v.setUint32(4, 38, true);
      [...'WAVEfmt '].forEach((c, i) => v.setUint8(8 + i, c.charCodeAt(0)));
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      [...'data'].forEach((c, i) => v.setUint8(36 + i, c.charCodeAt(0)));
      v.setUint32(40, 2, true);
      const a = this._packAudio();
      a.src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
      a.play()?.catch?.(() => {});
    } catch { /* no audio support */ }
  }

  /** Play clips back to back. Resolves true if the first one started. */
  async playSequence(urls, label) {
    if (this.muted) return false;
    this.stopAll();
    const myGen = this.generation;
    const audio = this._packAudio();
    this.activeAudio = audio;
    this.isSpeaking = true;
    this.activeLabel = label;
    this._notify();
    const finish = () => {
      if (this.generation !== myGen) return;
      this.activeAudio = null;
      this.isSpeaking = false;
      this.activeLabel = null;
      this._notify();
    };
    const playAt = async (i) => {
      if (this.generation !== myGen) return true;
      if (i >= urls.length) { finish(); return true; }
      audio.onended = () => { playAt(i + 1).catch(finish); };
      audio.onerror = finish;
      audio.src = urls[i];
      await audio.play();
      return true;
    };
    try {
      return await playAt(0);
    } catch {
      finish();
      return false;
    }
  }

  async playAudioUrl(url, label = 'Audio clip') {
    this.stopAll();
    const myGen = this.generation;

    const audio = this.createAudio(url);
    this.activeAudio = audio;
    this.isSpeaking = true;
    this.activeLabel = label;
    this._notify();

    audio.onended = () => {
      if (this.generation !== myGen) return;
      this.activeAudio = null;
      this.isSpeaking = false;
      this.activeLabel = null;
      this._notify();
    };
    audio.onerror = () => {
      if (this.generation !== myGen) return;
      this.activeAudio = null;
      this.isSpeaking = false;
      this.activeLabel = null;
      this._notify();
    };

    try {
      await audio.play();
      return { played: true, label, generation: myGen };
    } catch (err) {
      if (this.generation === myGen) {
        this.activeAudio = null;
        this.isSpeaking = false;
        this.activeLabel = null;
        this._notify();
      }
      return { played: false, error: err?.message || 'playback_failed' };
    }
  }
}

/**
 * Per-session gated controller for browser SpeechRecognition.
 * Defaults OFF; never instantiates or starts a recognizer without explicit
 * per-session consent.
 */
export class MicRecognitionController {
  constructor({
    getSpeechRecCtor = () =>
      typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null,
    isSecureContext = () => (typeof window !== 'undefined' ? Boolean(window.isSecureContext) : true),
  } = {}) {
    this.getSpeechRecCtor = getSpeechRecCtor;
    this.isSecureContext = isSecureContext;
    this.perSessionConsent = false; // Always defaults OFF; never persisted across sessions
    this.recognition = null;
    this.isListening = false;
    this.consentGeneration = 0;
  }

  setPerSessionConsent(enabled) {
    this.perSessionConsent = Boolean(enabled);
    if (!this.perSessionConsent) {
      this.consentGeneration += 1;
      this.stop();
    }
  }

  stop() {
    if (this.recognition && typeof this.recognition.stop === 'function') {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.isListening = false;
  }

  start({ locale = 'en-IN', onStart, onResult, onError, onEnd } = {}) {
    if (!this.perSessionConsent) {
      return { started: false, reason: 'mic_consent_off' };
    }
    if (!this.isSecureContext()) {
      return { started: false, reason: 'insecure_context' };
    }
    const SpeechRec = this.getSpeechRecCtor();
    if (!SpeechRec) {
      return { started: false, reason: 'speech_recognition_unsupported' };
    }
    if (this.isListening && this.recognition) {
      this.stop();
      return { started: false, reason: 'stopped_existing' };
    }

    const rec = new SpeechRec();
    const generation = this.consentGeneration;
    const isCurrent = () => this.perSessionConsent && this.consentGeneration === generation && this.recognition === rec;
    rec.lang = locale;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      if (!isCurrent()) return;
      this.isListening = true;
      if (onStart) onStart();
    };
    rec.onresult = (event) => {
      if (!isCurrent()) return;
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      if (onResult) onResult(transcript);
    };
    rec.onerror = (event) => {
      if (!isCurrent()) return;
      this.isListening = false;
      if (onError) onError(event?.error || 'unknown');
    };
    rec.onend = () => {
      if (!isCurrent()) return;
      this.isListening = false;
      if (onEnd) onEnd();
    };

    this.recognition = rec;
    rec.start();
    return { started: true, locale };
  }
}
