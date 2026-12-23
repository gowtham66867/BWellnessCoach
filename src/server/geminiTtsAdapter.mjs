/**
 * Server-side, fail-closed Gemini TTS Demo Adapter.
 *
 * Security & Privacy Design:
 * - Cloud voice defaults OFF; requires explicit `cloudVoiceConsent === true`.
 * - Accepts ONLY explicit, hard-coded fictional nonpersonal demo IDs from
 *   DEMO_TTS_ALLOWLIST — rejects arbitrary user/personal/wellness text and
 *   never accepts raw microphone audio.
 * - API key is read ONLY from server environment (`process.env.GEMINI_API_KEY`)
 *   and passed via `x-goog-api-key` header (never in URLs, files, or client responses).
 * - Uses injectable `fetchImpl` for fake-transport unit tests (no live API calls during build/test).
 *
 * Reference: https://aistudio.google.com/docs/speech-generation
 */

export const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';

export const ALLOWED_VOICES = Object.freeze(['Fola', 'Puck', 'Kore', 'Aoede']);

/**
 * Strict hard-coded allowlist of fictional, nonpersonal demo phrases ONLY.
 * Arbitrary personal/wellness text is intentionally rejected (fail-closed).
 */
export const DEMO_TTS_ALLOWLIST = Object.freeze({
  'screen-break-hinglish': {
    id: 'screen-break-hinglish',
    lang: 'hinglish',
    label: 'Screen Break (Hinglish · Nonpersonal Demo)',
    text: 'Namaste! Chalo ek chhota screen break lete hain. Look away for twenty seconds.',
  },
  'focus-breath-en': {
    id: 'focus-breath-en',
    lang: 'en',
    label: 'Focus Breath (English · Nonpersonal Demo)',
    text: 'Take three slow breaths before starting your twenty-five minute focus block.',
  },
  'sleep-winddown-hi': {
    id: 'sleep-winddown-hi',
    lang: 'hi',
    label: 'Sleep Wind-down (Hindi · Nonpersonal Demo)',
    text: 'शुभ रात्रि! सोने से पहले स्क्रीन बंद करके आंखों को आराम दें।',
  },
});

/**
 * Wrap raw 16-bit little-endian mono PCM into a standard 44-byte RIFF/WAVE buffer.
 */
export function wrapPcm16MonoToWav(pcmBuffer, sampleRate = 24000) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function parseSampleRate(mimeType) {
  const m = String(mimeType || '').match(/rate=(\d+)/i);
  return m ? Number(m[1]) : 24000;
}

/**
 * Fail-closed server-side synthesis for allowlisted nonpersonal demo text ONLY.
 *
 * @param {{
 *   demoId?: string,
 *   arbitraryText?: string,
 *   voiceName?: string,
 *   cloudVoiceConsent?: boolean,
 *   apiKey?: string,
 *   model?: string,
 *   fetchImpl?: typeof fetch,
 * }} params
 */
export async function synthesizeAllowlistedDemoSpeech({
  demoId,
  arbitraryText,
  voiceName = 'Fola',
  cloudVoiceConsent = false,
  apiKey = process.env.GEMINI_API_KEY || '',
  model = process.env.GEMINI_TTS_MODEL || DEFAULT_GEMINI_TTS_MODEL,
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch,
} = {}) {
  // 1. Fail closed: cloud voice consent defaults OFF
  if (cloudVoiceConsent !== true) {
    return {
      ok: false,
      status: 403,
      code: 'CLOUD_VOICE_CONSENT_OFF',
      error: 'Cloud voice is OFF by default. Enable Cloud Voice Consent to request allowlisted demo TTS.',
    };
  }

  // 2. Fail closed: never allow arbitrary personal/wellness text
  if (arbitraryText !== undefined && arbitraryText !== null && String(arbitraryText).trim() !== '') {
    return {
      ok: false,
      status: 403,
      code: 'ARBITRARY_TEXT_FORBIDDEN',
      error: 'Arbitrary personal or wellness text is blocked. Only hard-coded fictional nonpersonal demo IDs are allowed.',
    };
  }

  // 3. Fail closed: demoId must exist in hard-coded allowlist
  const demo = typeof demoId === 'string' && Object.prototype.hasOwnProperty.call(DEMO_TTS_ALLOWLIST, demoId)
    ? DEMO_TTS_ALLOWLIST[demoId]
    : null;
  if (!demo) {
    return {
      ok: false,
      status: 403,
      code: 'DEMO_ID_NOT_ALLOWLISTED',
      error: 'Requested demoId is not in the hard-coded nonpersonal demo allowlist.',
    };
  }

  // 4. Fail closed: voice must be allowlisted
  if (!ALLOWED_VOICES.includes(voiceName)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_VOICE',
      error: `Unsupported voice. Allowed voices: ${ALLOWED_VOICES.join(', ')}.`,
    };
  }

  // 5. Fail closed: API key must be configured in server env (never in files/client)
  const trimmedKey = String(apiKey || '').trim();
  if (!trimmedKey) {
    return {
      ok: false,
      status: 503,
      code: 'MISSING_SERVER_API_KEY',
      error: 'Server GEMINI_API_KEY is not configured. Falling back to local voice or prerecorded demo.',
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

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const requestBody = {
    contents: [
      {
        parts: [{ text: demo.text }],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': trimmedKey,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    if (!resp.ok) {
      return {
        ok: false,
        status: 502,
        code: 'UPSTREAM_TTS_ERROR',
        error: `Gemini TTS upstream error (HTTP ${resp.status}). Use local/offline fallback.`,
      };
    }

    const json = await resp.json();
    const inlineData = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) {
      return {
        ok: false,
        status: 502,
        code: 'INVALID_UPSTREAM_AUDIO',
        error: 'Gemini TTS response did not contain audio inlineData.',
      };
    }

    const rawBytes = Buffer.from(inlineData.data, 'base64');
    const mimeType = String(inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000');
    const wavBuffer = mimeType.toLowerCase().includes('wav')
      ? rawBytes
      : wrapPcm16MonoToWav(rawBytes, parseSampleRate(mimeType));

    return {
      ok: true,
      status: 200,
      model,
      voiceName,
      demoId: demo.id,
      mimeType: 'audio/wav',
      wavBuffer,
      provenance: 'gemini-tts-allowlisted-demo',
    };
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      return {
        ok: false,
        status: 504,
        code: 'UPSTREAM_TIMEOUT',
        error: 'Gemini TTS request timed out. Use local/offline fallback.',
      };
    }
    return {
      ok: false,
      status: 503,
      code: 'TRANSPORT_FAILURE',
      error: 'Network/transport failure calling Gemini TTS. Use local/offline fallback.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Shared internal caller for Google Gemini Speech Generation REST API.
 * Official contract: https://aistudio.google.com/docs/speech-generation
 */
async function callGeminiSpeechEndpoint({
  text,
  voiceName,
  apiKey,
  model,
  timeoutMs,
  fetchImpl,
  provenance,
  demoId = null,
}) {
  if (!ALLOWED_VOICES.includes(voiceName)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_VOICE',
      error: `Unsupported voice. Allowed voices: ${ALLOWED_VOICES.join(', ')}.`,
    };
  }

  const trimmedKey = String(apiKey || '').trim();
  if (!trimmedKey) {
    return {
      ok: false,
      status: 503,
      code: 'MISSING_SERVER_API_KEY',
      error: 'Server GEMINI_API_KEY is not configured. Falling back to local browser voice or text.',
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

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const requestBody = {
    contents: [{ parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': trimmedKey,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    if (!resp.ok) {
      return {
        ok: false,
        status: 502,
        code: 'UPSTREAM_TTS_ERROR',
        error: `Gemini TTS upstream error (HTTP ${resp.status}). Use local/offline fallback.`,
      };
    }

    const json = await resp.json();
    const inlineData = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) {
      return {
        ok: false,
        status: 502,
        code: 'INVALID_UPSTREAM_AUDIO',
        error: 'Gemini TTS response did not contain audio inlineData.',
      };
    }

    const rawBytes = Buffer.from(inlineData.data, 'base64');
    const mimeType = String(inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000');
    const wavBuffer = mimeType.toLowerCase().includes('wav')
      ? rawBytes
      : wrapPcm16MonoToWav(rawBytes, parseSampleRate(mimeType));

    return {
      ok: true,
      status: 200,
      model,
      voiceName,
      demoId,
      mimeType: 'audio/wav',
      wavBuffer,
      provenance,
    };
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      return {
        ok: false,
        status: 504,
        code: 'UPSTREAM_TIMEOUT',
        error: 'Gemini TTS request timed out. Use local/offline fallback.',
      };
    }
    return {
      ok: false,
      status: 503,
      code: 'TRANSPORT_FAILURE',
      error: 'Network/transport failure calling Gemini TTS. Use local/offline fallback.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Opt-in server-side Gemini TTS for spoken coach replies.
 * Requires explicit `cloudVoiceConsent === true`, bounds text length,
 * and fails closed if `GEMINI_API_KEY` is not set in server env.
 */
export async function synthesizeOptInSpeech({
  text,
  voiceName = 'Fola',
  cloudVoiceConsent = false,
  apiKey = process.env.GEMINI_API_KEY || '',
  model = process.env.GEMINI_TTS_MODEL || DEFAULT_GEMINI_TTS_MODEL,
  timeoutMs = 8000,
  maxChars = 600,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (cloudVoiceConsent !== true) {
    return {
      ok: false,
      status: 403,
      code: 'CLOUD_VOICE_CONSENT_OFF',
      error: 'Cloud voice is OFF by default. Enable explicit opt-in first.',
    };
  }

  const clean = String(text || '').trim();
  if (!clean) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_TEXT',
      error: 'No text provided for speech synthesis.',
    };
  }
  if (clean.length > maxChars) {
    return {
      ok: false,
      status: 400,
      code: 'TEXT_TOO_LONG',
      error: `Spoken text exceeds ${maxChars} characters.`,
    };
  }

  return callGeminiSpeechEndpoint({
    text: clean,
    voiceName,
    apiKey,
    model,
    timeoutMs,
    fetchImpl,
    provenance: 'gemini-tts-opt-in',
  });
}
