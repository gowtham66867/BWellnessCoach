/**
 * Firebase AI Logic Web TTS & Text boundary for Spark static hosting (Design Target).
 *
 * Official target:
 * - SDKs: `firebase/app`, `firebase/app-check` (`ReCaptchaEnterpriseProvider`), `firebase/ai` (`getAI`, `GoogleAIBackend`, `getGenerativeModel`)
 * - TTS Model: `gemini-3.8-flash-tts` (`responseModalities: ['AUDIO']`)
 * - Text Model: `gemini-2.5-flash`
 * - App Check enforced before `getAI()`
 *
 * Zero-install & Secret-Free Design:
 * - Does NOT import or bundle the Firebase SDK yet.
 * - Uses dependency injection (`generateSpeechImpl`, `generateTextImpl`) so it stays
 *   disabled / unconfigured until the SDK, Firebase project, and App Check are set up.
 * - Allows ONLY fixed generic fictional phrases/prompts — never local wellness
 *   entries, arbitrary speech, or personal data.
 */

export const FIREBASE_TTS_MODEL = 'gemini-3.8-flash-tts';
export const FIREBASE_TEXT_MODEL = 'gemini-2.5-flash';

export const FIREBASE_TTS_VOICES = Object.freeze(['Fola', 'Puck', 'Kore', 'Aoede']);

export const FREE_TIER_DATA_NOTICE =
  'Gemini Developer API Free Tier notice: submitted text may be used by Google to improve/train models and reviewed by human annotators. Only fixed generic fictional phrases/prompts are allowed — never local wellness entries, arbitrary speech, or personal data.';

export const FREE_TIER_DEMO_PHRASES = Object.freeze({
  'screen-break-hinglish': {
    id: 'screen-break-hinglish',
    lang: 'hinglish',
    label: 'Screen Break (Hinglish · Generic Fictional Demo)',
    text: 'Namaste! Chalo ek chhota screen break lete hain. Look away for twenty seconds.',
  },
  'focus-breath-en': {
    id: 'focus-breath-en',
    lang: 'en',
    label: 'Focus Breath (English · Generic Fictional Demo)',
    text: 'Take three slow breaths before starting your twenty-five minute focus block.',
  },
  'sleep-winddown-hi': {
    id: 'sleep-winddown-hi',
    lang: 'hi',
    label: 'Sleep Wind-down (Hindi · Generic Fictional Demo)',
    text: 'शुभ रात्रि! सोने से पहले स्क्रीन बंद करके आंखों को आराम दें।',
  },
});

export const FREE_TIER_TEXT_PROMPTS = Object.freeze({
  'eye-break-reflection': {
    id: 'eye-break-reflection',
    lang: 'en',
    label: '20-20-20 Eye Break Cue (Generic Fictional)',
    prompt: 'Give one short, friendly 2-sentence reminder to take a 20-second eye break away from screens.',
    localFallback: 'Look about 20 feet away for 20 seconds and blink slowly to rest your eyes.',
  },
  'mindful-breath-cue': {
    id: 'mindful-breath-cue',
    lang: 'hinglish',
    label: 'Calm Breath Nudge (Hinglish Generic)',
    prompt: 'Give one short, calm 2-sentence Hinglish breathing nudge for a quick desk break.',
    localFallback: 'Teen gehri saans lein — dheere se andar aur bahar, bina kisi jaldi ke.',
  },
  'evening-screen-off': {
    id: 'evening-screen-off',
    lang: 'hi',
    label: 'Evening Wind-down (Hindi Generic)',
    prompt: 'Give one short, gentle 2-sentence Hindi reminder to dim screens before sleep.',
    localFallback: 'सोने से पहले स्क्रीन की रोशनी कम करें और आंखों को थोड़ा आराम दें।',
  },
});

/**
 * Create a fail-closed, mockable Firebase AI Logic client (TTS + Text).
 * Disabled/unconfigured by default until `config`, `appCheckConfigured: true`,
 * and at least one injected SDK implementation are explicitly supplied.
 */
export function createFirebaseAiLogicTtsClient({
  config = null,
  appCheckConfigured = false,
  generateSpeechImpl = null,
  generateTextImpl = null,
} = {}) {
  const hasProjectConfig = Boolean(config && config.projectId && config.appId);
  const hasSpeechImpl = typeof generateSpeechImpl === 'function';
  const hasTextImpl = typeof generateTextImpl === 'function';
  const isConfigured = Boolean(hasProjectConfig && appCheckConfigured === true && hasSpeechImpl);
  const isTextConfigured = Boolean(hasProjectConfig && appCheckConfigured === true && hasTextImpl);

  return {
    model: FIREBASE_TTS_MODEL,
    textModel: FIREBASE_TEXT_MODEL,
    isConfigured,
    isTextConfigured,
    appCheckEnforced: true,

    getStatusText() {
      if (!isConfigured && !isTextConfigured) {
        return 'Firebase AI Logic (TTS & Text): Disabled (SDK, Firebase project & App Check setup needed — using local fallback)';
      }
      return 'Firebase AI Logic (TTS & Text): Ready (App Check enforced · opt-in OFF by default)';
    },

    async synthesizeFreeTierDemo({
      phraseId,
      arbitraryText,
      voiceName = 'Fola',
      freeTierConsent = false,
    } = {}) {
      if (freeTierConsent !== true) {
        return {
          ok: false,
          code: 'FREE_TIER_CONSENT_OFF',
          error: 'Explicit Free-Tier consent is OFF. Using local voice or prerecorded Fola.',
          useLocalFallback: true,
        };
      }

      if (arbitraryText !== undefined && arbitraryText !== null && String(arbitraryText).trim() !== '') {
        return {
          ok: false,
          code: 'ARBITRARY_TEXT_FORBIDDEN',
          error: 'Local wellness entries, arbitrary speech, and personal data are blocked on the Free-Tier demo.',
          useLocalFallback: true,
        };
      }

      const phrase =
        typeof phraseId === 'string' && Object.prototype.hasOwnProperty.call(FREE_TIER_DEMO_PHRASES, phraseId)
          ? FREE_TIER_DEMO_PHRASES[phraseId]
          : null;
      if (!phrase) {
        return {
          ok: false,
          code: 'PHRASE_NOT_WHITELISTED',
          error: 'Requested phraseId is not in the fixed generic fictional whitelist.',
          useLocalFallback: true,
        };
      }

      if (!FIREBASE_TTS_VOICES.includes(voiceName)) {
        return {
          ok: false,
          code: 'INVALID_VOICE',
          error: `Unsupported voice. Allowed: ${FIREBASE_TTS_VOICES.join(', ')}.`,
          useLocalFallback: true,
        };
      }

      if (!isConfigured) {
        return {
          ok: false,
          code: 'FIREBASE_AI_LOGIC_UNCONFIGURED',
          error: 'Firebase AI Logic SDK, project, and App Check are not configured yet. Falling back to local voice.',
          useLocalFallback: true,
        };
      }

      try {
        const result = await generateSpeechImpl({
          model: FIREBASE_TTS_MODEL,
          text: phrase.text,
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        });
        if (!result || !result.audioData) {
          return {
            ok: false,
            code: 'EMPTY_AUDIO_RESPONSE',
            error: 'Firebase AI Logic returned no audio data. Falling back to local voice.',
            useLocalFallback: true,
          };
        }
        return {
          ok: true,
          model: FIREBASE_TTS_MODEL,
          voiceName,
          phraseId: phrase.id,
          mimeType: result.mimeType || 'audio/wav',
          audioData: result.audioData,
          provenance: 'firebase-ai-logic-free-tier-demo',
        };
      } catch {
        return {
          ok: false,
          code: 'FIREBASE_AI_LOGIC_ERROR',
          error: 'Firebase AI Logic TTS call failed. Falling back to local voice.',
          useLocalFallback: true,
        };
      }
    },

    async generateFreeTierTextDemo({
      promptId,
      arbitraryText,
      freeTierConsent = false,
    } = {}) {
      if (freeTierConsent !== true) {
        return {
          ok: false,
          code: 'FREE_TIER_CONSENT_OFF',
          error: 'Explicit Free-Tier consent is OFF. Using local guidance.',
          useLocalFallback: true,
        };
      }

      if (arbitraryText !== undefined && arbitraryText !== null && String(arbitraryText).trim() !== '') {
        return {
          ok: false,
          code: 'ARBITRARY_TEXT_FORBIDDEN',
          error: 'Local wellness entries, arbitrary speech, and personal data are blocked on the Free-Tier demo.',
          useLocalFallback: true,
        };
      }

      const item =
        typeof promptId === 'string' && Object.prototype.hasOwnProperty.call(FREE_TIER_TEXT_PROMPTS, promptId)
          ? FREE_TIER_TEXT_PROMPTS[promptId]
          : null;
      if (!item) {
        return {
          ok: false,
          code: 'PROMPT_NOT_WHITELISTED',
          error: 'Requested promptId is not in the fixed generic fictional whitelist.',
          useLocalFallback: true,
        };
      }

      if (!isTextConfigured) {
        return {
          ok: false,
          code: 'FIREBASE_AI_LOGIC_UNCONFIGURED',
          error: 'Firebase AI Logic text SDK, project, and App Check are not configured yet. Using local fallback.',
          fallbackText: item.localFallback,
          useLocalFallback: true,
        };
      }

      try {
        const result = await generateTextImpl({
          model: FIREBASE_TEXT_MODEL,
          prompt: item.prompt,
        });
        const text = String(result?.text || '').trim();
        if (!text) {
          return {
            ok: false,
            code: 'EMPTY_TEXT_RESPONSE',
            error: 'Firebase AI Logic returned empty text. Using local fallback.',
            fallbackText: item.localFallback,
            useLocalFallback: true,
          };
        }
        return {
          ok: true,
          model: FIREBASE_TEXT_MODEL,
          promptId: item.id,
          text,
          provenance: 'firebase-ai-logic-free-tier-text-demo',
        };
      } catch {
        return {
          ok: false,
          code: 'FIREBASE_AI_LOGIC_ERROR',
          error: 'Firebase AI Logic text call failed. Using local fallback.',
          fallbackText: item.localFallback,
          useLocalFallback: true,
        };
      }
    },
  };
}
