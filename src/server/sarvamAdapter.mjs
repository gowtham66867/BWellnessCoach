/**
 * Server-side, disabled-by-default Sarvam AI TTS & LLM Demo Adapter.
 *
 * Security & Privacy Design:
 * - Disabled by default (`enabled === false` unless `SARVAM_ENABLE_DEMO === 'true'`).
 * - Keeps `SARVAM_API_KEY` strictly server-side (`api-subscription-key` header) —
 *   never in browser code, static assets, URLs, or error messages.
 * - Requires explicit `sarvamConsent === true`.
 * - Allows ONLY fixed generic fictional sample inputs (`SARVAM_DEMO_PHRASES` and
 *   `SARVAM_DEMO_PROMPTS`) — rejects any arbitrary or personal wellness data.
 * - Uses injectable `fetchImpl` for mocked tests (no live calls or credit usage).
 *
 * Official Docs: https://docs.sarvam.ai
 */

export const SARVAM_TTS_ENDPOINT = 'https://api.sarvam.ai/text-to-speech';
export const SARVAM_LLM_ENDPOINT = 'https://api.sarvam.ai/v1/chat/completions';
export const DEFAULT_SARVAM_TTS_MODEL = 'bulbul:v2';
export const DEFAULT_SARVAM_LLM_MODEL = 'sarvam-m';

export const SARVAM_DEMO_PHRASES = Object.freeze({
  'screen-break-hinglish': {
    id: 'screen-break-hinglish',
    targetLangCode: 'hi-IN',
    speaker: 'anushka',
    text: 'Namaste! Chalo ek chhota screen break lete hain. Look away for twenty seconds.',
  },
  'focus-breath-en': {
    id: 'focus-breath-en',
    targetLangCode: 'en-IN',
    speaker: 'anushka',
    text: 'Take three slow breaths before starting your twenty-five minute focus block.',
  },
  'sleep-winddown-hi': {
    id: 'sleep-winddown-hi',
    targetLangCode: 'hi-IN',
    speaker: 'anushka',
    text: 'शुभ रात्रि! सोने से पहले स्क्रीन बंद करके आंखों को आराम दें।',
  },
});

export const SARVAM_DEMO_PROMPTS = Object.freeze({
  'eye-break-reflection': {
    id: 'eye-break-reflection',
    prompt: 'Give one short 2-sentence reminder to take a 20-second eye break away from screens.',
    localFallback: 'Look about 20 feet away for 20 seconds and blink slowly to rest your eyes.',
  },
  'mindful-breath-cue': {
    id: 'mindful-breath-cue',
    prompt: 'Give one short 2-sentence Hinglish breathing nudge for a quick desk break.',
    localFallback: 'Teen gehri saans lein — dheere se andar aur bahar, bina kisi jaldi ke.',
  },
});

function checkCommonGates({ enabled, sarvamConsent, arbitraryText, apiKey, fetchImpl }) {
  if (enabled !== true) {
    return {
      ok: false,
      status: 503,
      code: 'SARVAM_DISABLED_BY_DEFAULT',
      error: 'Sarvam integration is disabled by default. Set SARVAM_ENABLE_DEMO=true on a private server to enable.',
    };
  }
  if (sarvamConsent !== true) {
    return {
      ok: false,
      status: 403,
      code: 'SARVAM_CONSENT_OFF',
      error: 'Explicit Sarvam consent is OFF. Using local voice/guidance.',
    };
  }
  if (arbitraryText !== undefined && arbitraryText !== null && String(arbitraryText).trim() !== '') {
    return {
      ok: false,
      status: 403,
      code: 'ARBITRARY_TEXT_FORBIDDEN',
      error: 'Personal wellness data and arbitrary text are blocked. Only fixed fictional sample inputs are allowed.',
    };
  }
  const trimmedKey = String(apiKey || '').trim();
  if (!trimmedKey) {
    return {
      ok: false,
      status: 503,
      code: 'MISSING_SARVAM_API_KEY',
      error: 'Server SARVAM_API_KEY is not configured. Using local fallback.',
    };
  }
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      status: 503,
      code: 'NO_FETCH_TRANSPORT',
      error: 'No HTTP transport available on server.',
    };
  }
  return { ok: true, trimmedKey };
}

/**
 * Fail-closed Sarvam TTS demo synthesis for fixed fictional phrases only.
 */
export async function synthesizeSarvamDemoSpeech({
  phraseId,
  arbitraryText,
  sarvamConsent = false,
  enabled = process.env.SARVAM_ENABLE_DEMO === 'true',
  apiKey = process.env.SARVAM_API_KEY || '',
  model = DEFAULT_SARVAM_TTS_MODEL,
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch,
} = {}) {
  const gate = checkCommonGates({ enabled, sarvamConsent, arbitraryText, apiKey, fetchImpl });
  if (!gate.ok) return gate;

  const phrase =
    typeof phraseId === 'string' && Object.prototype.hasOwnProperty.call(SARVAM_DEMO_PHRASES, phraseId)
      ? SARVAM_DEMO_PHRASES[phraseId]
      : null;
  if (!phrase) {
    return {
      ok: false,
      status: 403,
      code: 'DEMO_ID_NOT_ALLOWLISTED',
      error: 'Requested phraseId is not in the fixed fictional Sarvam phrase list.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetchImpl(SARVAM_TTS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': gate.trimmedKey,
      },
      body: JSON.stringify({
        inputs: [phrase.text],
        target_language_code: phrase.targetLangCode,
        speaker: phrase.speaker,
        model,
      }),
      signal: controller.signal,
    });

    if (resp.status === 402) {
      return {
        ok: false,
        status: 402,
        code: 'CREDITS_EXHAUSTED',
        error: 'Sarvam AI credits exhausted (HTTP 402). Falling back to local voice.',
      };
    }
    if (!resp.ok) {
      return {
        ok: false,
        status: 502,
        code: 'UPSTREAM_SARVAM_ERROR',
        error: `Sarvam TTS upstream error (HTTP ${resp.status}). Falling back to local voice.`,
      };
    }

    const json = await resp.json();
    const audioBase64 = json?.audios?.[0];
    if (!audioBase64) {
      return {
        ok: false,
        status: 502,
        code: 'INVALID_UPSTREAM_AUDIO',
        error: 'Sarvam TTS response did not contain audio bytes.',
      };
    }

    return {
      ok: true,
      status: 200,
      model,
      phraseId: phrase.id,
      mimeType: 'audio/wav',
      wavBuffer: Buffer.from(audioBase64, 'base64'),
      provenance: 'sarvam-tts-fictional-demo',
    };
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      return {
        ok: false,
        status: 504,
        code: 'UPSTREAM_TIMEOUT',
        error: 'Sarvam TTS request timed out. Falling back to local voice.',
      };
    }
    return {
      ok: false,
      status: 503,
      code: 'TRANSPORT_FAILURE',
      error: 'Network failure calling Sarvam TTS. Falling back to local voice.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fail-closed Sarvam LLM demo text generation for fixed fictional prompts only.
 */
export async function generateSarvamDemoText({
  promptId,
  arbitraryText,
  sarvamConsent = false,
  enabled = process.env.SARVAM_ENABLE_DEMO === 'true',
  apiKey = process.env.SARVAM_API_KEY || '',
  model = DEFAULT_SARVAM_LLM_MODEL,
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch,
} = {}) {
  const gate = checkCommonGates({ enabled, sarvamConsent, arbitraryText, apiKey, fetchImpl });
  if (!gate.ok) return gate;

  const item =
    typeof promptId === 'string' && Object.prototype.hasOwnProperty.call(SARVAM_DEMO_PROMPTS, promptId)
      ? SARVAM_DEMO_PROMPTS[promptId]
      : null;
  if (!item) {
    return {
      ok: false,
      status: 403,
      code: 'DEMO_ID_NOT_ALLOWLISTED',
      error: 'Requested promptId is not in the fixed fictional Sarvam prompt list.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetchImpl(SARVAM_LLM_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': gate.trimmedKey,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: item.prompt }],
        max_tokens: 120,
      }),
      signal: controller.signal,
    });

    if (resp.status === 402) {
      return {
        ok: false,
        status: 402,
        code: 'CREDITS_EXHAUSTED',
        error: 'Sarvam AI credits exhausted (HTTP 402). Using local fallback.',
        fallbackText: item.localFallback,
      };
    }
    if (!resp.ok) {
      return {
        ok: false,
        status: 502,
        code: 'UPSTREAM_SARVAM_ERROR',
        error: `Sarvam LLM upstream error (HTTP ${resp.status}). Using local fallback.`,
        fallbackText: item.localFallback,
      };
    }

    const json = await resp.json();
    const text = String(json?.choices?.[0]?.message?.content || '').trim();
    if (!text) {
      return {
        ok: false,
        status: 502,
        code: 'EMPTY_LLM_RESPONSE',
        error: 'Sarvam LLM returned empty text. Using local fallback.',
        fallbackText: item.localFallback,
      };
    }

    return {
      ok: true,
      status: 200,
      model,
      promptId: item.id,
      text,
      provenance: 'sarvam-llm-fictional-demo',
    };
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      return {
        ok: false,
        status: 504,
        code: 'UPSTREAM_TIMEOUT',
        error: 'Sarvam LLM request timed out. Using local fallback.',
        fallbackText: item.localFallback,
      };
    }
    return {
      ok: false,
      status: 503,
      code: 'TRANSPORT_FAILURE',
      error: 'Network failure calling Sarvam LLM. Using local fallback.',
      fallbackText: item.localFallback,
    };
  } finally {
    clearTimeout(timer);
  }
}
