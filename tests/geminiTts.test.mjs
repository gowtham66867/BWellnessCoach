import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import {
  synthesizeAllowlistedDemoSpeech,
  synthesizeOptInSpeech,
  wrapPcm16MonoToWav,
  DEMO_TTS_ALLOWLIST,
} from '../src/server/geminiTtsAdapter.mjs';
import { createRequestHandler, resolveSafePath } from '../server.mjs';

test('Gemini TTS adapter fails closed when consent is OFF, text is arbitrary, demoId is invalid, or API key is missing', async () => {
  let fetchCalls = 0;
  const fakeFetch = async () => {
    fetchCalls += 1;
    throw new Error('Should not be called');
  };

  // 1. Default consent OFF
  const r1 = await synthesizeAllowlistedDemoSpeech({
    demoId: 'screen-break-hinglish',
    apiKey: 'FAKE_TEST_KEY',
    fetchImpl: fakeFetch,
  });
  assert.equal(r1.ok, false);
  assert.equal(r1.code, 'CLOUD_VOICE_CONSENT_OFF');

  // 2. Arbitrary personal/wellness text rejected even with consent ON
  const r2 = await synthesizeAllowlistedDemoSpeech({
    demoId: 'screen-break-hinglish',
    arbitraryText: 'My HbA1c is 6.8 and my phone is 9876543210',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_TEST_KEY',
    fetchImpl: fakeFetch,
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'ARBITRARY_TEXT_FORBIDDEN');

  // 3. Unknown demoId rejected
  const r3 = await synthesizeAllowlistedDemoSpeech({
    demoId: 'not-in-allowlist',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_TEST_KEY',
    fetchImpl: fakeFetch,
  });
  assert.equal(r3.ok, false);
  assert.equal(r3.code, 'DEMO_ID_NOT_ALLOWLISTED');

  // 4. Missing server API key rejected
  const r4 = await synthesizeAllowlistedDemoSpeech({
    demoId: 'screen-break-hinglish',
    cloudVoiceConsent: true,
    apiKey: '',
    fetchImpl: fakeFetch,
  });
  assert.equal(r4.ok, false);
  assert.equal(r4.code, 'MISSING_SERVER_API_KEY');

  assert.equal(fetchCalls, 0);
});

test('Gemini TTS adapter succeeds with fake transport, wraps PCM into valid WAV, and keeps key out of URL', async () => {
  const fakePcm = Buffer.alloc(480, 0); // 10ms of 24kHz 16-bit mono silence
  let capturedUrl = '';
  let capturedHeaders = null;
  let capturedBody = null;

  const fakeFetch = async (url, init) => {
    capturedUrl = url;
    capturedHeaders = init.headers;
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/L16;codec=pcm;rate=24000',
                      data: fakePcm.toString('base64'),
                    },
                  },
                ],
              },
            },
          ],
        };
      },
    };
  };

  const res = await synthesizeAllowlistedDemoSpeech({
    demoId: 'screen-break-hinglish',
    voiceName: 'Fola',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_SECRET_KEY_123',
    fetchImpl: fakeFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(res.mimeType, 'audio/wav');
  assert.equal(res.provenance, 'gemini-tts-allowlisted-demo');
  assert.ok(!capturedUrl.includes('FAKE_SECRET_KEY_123'), 'API key must never appear in URL');
  assert.equal(capturedHeaders['x-goog-api-key'], 'FAKE_SECRET_KEY_123');
  assert.deepEqual(capturedBody.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(
    capturedBody.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,
    'Fola'
  );
  assert.equal(capturedBody.contents[0].parts[0].text, DEMO_TTS_ALLOWLIST['screen-break-hinglish'].text);

  // Verify valid 44-byte RIFF/WAVE header + PCM payload
  assert.equal(res.wavBuffer.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(res.wavBuffer.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(res.wavBuffer.length, 44 + fakePcm.length);
});

test('Gemini TTS adapter handles upstream HTTP errors and transport failures gracefully without leaking keys', async () => {
  const rErr = await synthesizeAllowlistedDemoSpeech({
    demoId: 'focus-breath-en',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_SECRET_KEY_999',
    fetchImpl: async () => ({ ok: false, status: 429 }),
  });
  assert.equal(rErr.ok, false);
  assert.equal(rErr.code, 'UPSTREAM_TTS_ERROR');
  assert.ok(!rErr.error.includes('FAKE_SECRET_KEY_999'));

  const rNet = await synthesizeAllowlistedDemoSpeech({
    demoId: 'focus-breath-en',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_SECRET_KEY_999',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(rNet.ok, false);
  assert.equal(rNet.code, 'TRANSPORT_FAILURE');
  assert.ok(!rNet.error.includes('FAKE_SECRET_KEY_999'));
});

test('server POST /api/tts/demo enforces fail-closed policy and prerecorded Fola WAV asset exists', async () => {
  const wavPath = resolveSafePath('/assets/demo/fola-screen-break-prerecorded.wav');
  assert.ok(wavPath && fs.existsSync(wavPath), 'Prerecorded Fola WAV must exist in public/assets/demo');
  const header = fs.readFileSync(wavPath).subarray(0, 12);
  assert.equal(header.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(header.subarray(8, 12).toString('ascii'), 'WAVE');

  const handler = createRequestHandler({
    ttsFetchImpl: async () => {
      throw new Error('Should not reach upstream when consent is off');
    },
  });

  const req = new EventEmitter();
  req.method = 'POST';
  req.url = '/api/tts/demo';

  let status = 0;
  let body = '';
  const res = {
    writeHead(code) {
      status = code;
    },
    end(chunk = '') {
      body += chunk;
    },
  };

  const done = handler(req, res);
  req.emit('data', JSON.stringify({ demoId: 'screen-break-hinglish', cloudVoiceConsent: false }));
  req.emit('end');
  await done;

  assert.equal(status, 403);
  assert.match(body, /CLOUD_VOICE_CONSENT_OFF/);

  // Quick sanity check on wrapPcm16MonoToWav helper
  const wrapped = wrapPcm16MonoToWav(Buffer.alloc(32), 24000);
  assert.equal(wrapped.length, 76);
});

test('synthesizeOptInSpeech fails closed without consent, empty/long text, or missing server key, and succeeds with mocked transport', async () => {
  let calls = 0;
  const noCallFetch = async () => {
    calls += 1;
    throw new Error('Should not be called');
  };

  const rOff = await synthesizeOptInSpeech({
    text: 'Take a 20-second eye break.',
    cloudVoiceConsent: false,
    apiKey: 'FAKE_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rOff.ok, false);
  assert.equal(rOff.code, 'CLOUD_VOICE_CONSENT_OFF');

  const rEmpty = await synthesizeOptInSpeech({
    text: '   ',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rEmpty.ok, false);
  assert.equal(rEmpty.code, 'EMPTY_TEXT');

  const rLong = await synthesizeOptInSpeech({
    text: 'x'.repeat(601),
    cloudVoiceConsent: true,
    apiKey: 'FAKE_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rLong.ok, false);
  assert.equal(rLong.code, 'TEXT_TOO_LONG');

  const rNoKey = await synthesizeOptInSpeech({
    text: 'Take a 20-second eye break.',
    cloudVoiceConsent: true,
    apiKey: '',
    fetchImpl: noCallFetch,
  });
  assert.equal(rNoKey.ok, false);
  assert.equal(rNoKey.status, 503);
  assert.equal(rNoKey.code, 'MISSING_SERVER_API_KEY');
  assert.equal(calls, 0);

  // Mocked upstream Gemini response
  const fakePcm = Buffer.alloc(320, 1);
  let capturedHeaderKey = '';
  let capturedVoice = '';
  const okFetch = async (_url, init) => {
    capturedHeaderKey = init.headers['x-goog-api-key'];
    const parsed = JSON.parse(init.body);
    capturedVoice = parsed.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: fakePcm.toString('base64') } }],
              },
            },
          ],
        };
      },
    };
  };

  const rOk = await synthesizeOptInSpeech({
    text: 'Take a 20-second eye break.',
    voiceName: 'Puck',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_OPTIN_KEY',
    fetchImpl: okFetch,
  });
  assert.equal(rOk.ok, true);
  assert.equal(rOk.provenance, 'gemini-tts-opt-in');
  assert.equal(capturedHeaderKey, 'FAKE_OPTIN_KEY');
  assert.equal(capturedVoice, 'Puck');
  assert.equal(rOk.wavBuffer.subarray(0, 4).toString('ascii'), 'RIFF');
});

test('server POST /api/tts/speak enforces consent and returns 503 setup-needed when GEMINI_API_KEY is unset', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const handler = createRequestHandler({
      ttsFetchImpl: async () => {
        throw new Error('Should not reach upstream without key');
      },
    });

    const invoke = (bodyObj) =>
      new Promise((resolve) => {
        const req = new EventEmitter();
        req.method = 'POST';
        req.url = '/api/tts/speak';
        req.headers = { 'content-type': 'application/json' };
        let status = 0;
        let body = '';
        const res = {
          writeHead(code) {
            status = code;
          },
          end(chunk = '') {
            body += chunk;
            resolve({ status, body });
          },
        };
        handler(req, res);
        req.emit('data', JSON.stringify(bodyObj));
        req.emit('end');
      });

    const r403 = await invoke({ text: 'Synthetic hello', cloudVoiceConsent: false });
    assert.equal(r403.status, 403);
    assert.match(r403.body, /CLOUD_VOICE_CONSENT_OFF/);

    const r503 = await invoke({ text: 'Synthetic hello', cloudVoiceConsent: true });
    assert.equal(r503.status, 503);
    assert.match(r503.body, /MISSING_SERVER_API_KEY/);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
