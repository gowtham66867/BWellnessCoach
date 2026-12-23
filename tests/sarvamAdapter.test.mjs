import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import {
  SARVAM_TTS_ENDPOINT,
  SARVAM_LLM_ENDPOINT,
  SARVAM_DEMO_PHRASES,
  SARVAM_DEMO_PROMPTS,
  synthesizeSarvamDemoSpeech,
  generateSarvamDemoText,
} from '../src/server/sarvamAdapter.mjs';
import { createRequestHandler } from '../server.mjs';

test('Sarvam adapter is disabled by default, requires explicit consent, and blocks personal wellness data', async () => {
  let calls = 0;
  const noCallFetch = async () => {
    calls += 1;
    throw new Error('Should not be called');
  };

  // 1. Disabled by default
  const rDisabled = await synthesizeSarvamDemoSpeech({
    phraseId: 'screen-break-hinglish',
    sarvamConsent: true,
    apiKey: 'FAKE_SARVAM_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rDisabled.ok, false);
  assert.equal(rDisabled.code, 'SARVAM_DISABLED_BY_DEFAULT');

  // 2. Consent OFF
  const rConsent = await generateSarvamDemoText({
    promptId: 'eye-break-reflection',
    enabled: true,
    sarvamConsent: false,
    apiKey: 'FAKE_SARVAM_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rConsent.ok, false);
  assert.equal(rConsent.code, 'SARVAM_CONSENT_OFF');

  // 3. Personal wellness data / arbitrary text blocked
  const rPersonalTts = await synthesizeSarvamDemoSpeech({
    phraseId: 'screen-break-hinglish',
    arbitraryText: 'My HbA1c is 6.9 and Aadhaar 1234 5678 9012',
    enabled: true,
    sarvamConsent: true,
    apiKey: 'FAKE_SARVAM_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rPersonalTts.ok, false);
  assert.equal(rPersonalTts.code, 'ARBITRARY_TEXT_FORBIDDEN');

  const rPersonalLlm = await generateSarvamDemoText({
    promptId: 'eye-break-reflection',
    arbitraryText: 'Analyze my sleep log of 4 hours',
    enabled: true,
    sarvamConsent: true,
    apiKey: 'FAKE_SARVAM_KEY',
    fetchImpl: noCallFetch,
  });
  assert.equal(rPersonalLlm.ok, false);
  assert.equal(rPersonalLlm.code, 'ARBITRARY_TEXT_FORBIDDEN');

  assert.equal(calls, 0);
});

test('Sarvam adapter succeeds with mocked TTS & LLM transports and handles 402 credits exhausted cleanly', async () => {
  const fakeWavBase64 = Buffer.from('RIFF\x00\x00\x00\x00WAVE').toString('base64');
  let capturedUrl = '';
  let capturedHeader = '';

  const ttsRes = await synthesizeSarvamDemoSpeech({
    phraseId: 'focus-breath-en',
    enabled: true,
    sarvamConsent: true,
    apiKey: 'FAKE_SARVAM_SECRET',
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedHeader = init.headers['api-subscription-key'];
      return {
        ok: true,
        status: 200,
        async json() {
          return { audios: [fakeWavBase64] };
        },
      };
    },
  });
  assert.equal(ttsRes.ok, true);
  assert.equal(capturedUrl, SARVAM_TTS_ENDPOINT);
  assert.equal(capturedHeader, 'FAKE_SARVAM_SECRET');
  assert.equal(ttsRes.provenance, 'sarvam-tts-fictional-demo');
  assert.equal(ttsRes.wavBuffer.subarray(0, 4).toString('ascii'), 'RIFF');

  const llmRes = await generateSarvamDemoText({
    promptId: 'mindful-breath-cue',
    enabled: true,
    sarvamConsent: true,
    apiKey: 'FAKE_SARVAM_SECRET',
    fetchImpl: async (url, init) => {
      assert.equal(url, SARVAM_LLM_ENDPOINT);
      assert.equal(init.headers['api-subscription-key'], 'FAKE_SARVAM_SECRET');
      const body = JSON.parse(init.body);
      assert.equal(body.messages[0].content, SARVAM_DEMO_PROMPTS['mindful-breath-cue'].prompt);
      return {
        ok: true,
        status: 200,
        async json() {
          return { choices: [{ message: { content: 'Teen gehri saans lein.' } }] };
        },
      };
    },
  });
  assert.equal(llmRes.ok, true);
  assert.equal(llmRes.provenance, 'sarvam-llm-fictional-demo');
  assert.equal(llmRes.text, 'Teen gehri saans lein.');

  // 402 credits exhausted -> clean fallback without leaking key
  const r402 = await generateSarvamDemoText({
    promptId: 'eye-break-reflection',
    enabled: true,
    sarvamConsent: true,
    apiKey: 'FAKE_SARVAM_SECRET',
    fetchImpl: async () => ({ ok: false, status: 402 }),
  });
  assert.equal(r402.ok, false);
  assert.equal(r402.status, 402);
  assert.equal(r402.code, 'CREDITS_EXHAUSTED');
  assert.ok(r402.fallbackText);
  assert.ok(!r402.error.includes('FAKE_SARVAM_SECRET'));
});

test('server Sarvam routes block non-loopback public access and static preview contains no Sarvam key or server code', async () => {
  const handler = createRequestHandler({
    ttsFetchImpl: async () => {
      throw new Error('Should not reach upstream');
    },
  });

  const invoke = ({ url, remoteAddress, body }) =>
    new Promise((resolve) => {
      const req = new EventEmitter();
      req.method = 'POST';
      req.url = url;
      req.headers = { 'content-type': 'application/json' };
      req.socket = { remoteAddress };
      let status = 0;
      let respBody = '';
      const res = {
        writeHead(code) {
          status = code;
        },
        end(chunk = '') {
          respBody += chunk;
          resolve({ status, body: respBody });
        },
      };
      handler(req, res);
      req.emit('data', JSON.stringify(body));
      req.emit('end');
    });

  // Non-loopback request rejected (no unrestricted public endpoint)
  const rPublic = await invoke({
    url: '/api/sarvam/tts/demo',
    remoteAddress: '203.0.113.42',
    body: { phraseId: 'screen-break-hinglish', sarvamConsent: true },
  });
  assert.equal(rPublic.status, 403);
  assert.match(rPublic.body, /PUBLIC_ENDPOINT_DISABLED/);

  // Loopback request fails closed because SARVAM_ENABLE_DEMO defaults OFF
  const rLoopback = await invoke({
    url: '/api/sarvam/llm/demo',
    remoteAddress: '127.0.0.1',
    body: { promptId: 'eye-break-reflection', sarvamConsent: true },
  });
  assert.equal(rLoopback.status, 503);
  assert.match(rLoopback.body, /SARVAM_DISABLED_BY_DEFAULT/);

  // Static preview must have no Sarvam server adapter or key
  assert.ok(!fs.existsSync('BWellnessCoach-static-preview/src/server'));
  assert.ok(!fs.existsSync('BWellnessCoach-static-preview/src/server/sarvamAdapter.mjs'));
  assert.ok(SARVAM_DEMO_PHRASES['screen-break-hinglish']);
});

test('prerecorded Sarvam Aditi MP3 is valid, synced, served as audio/mpeg, and clearly labeled prerecorded', async () => {
  const pubMp3 = 'BWellnessCoach/public/assets/demo/sarvam-aditi-eye-break-prerecorded.mp3';
  const prevMp3 = 'BWellnessCoach-static-preview/assets/demo/sarvam-aditi-eye-break-prerecorded.mp3';
  assert.ok(fs.existsSync(pubMp3), 'public MP3 missing');
  assert.ok(fs.existsSync(prevMp3), 'static-preview MP3 missing');

  const pubBuf = fs.readFileSync(pubMp3);
  const prevBuf = fs.readFileSync(prevMp3);
  assert.ok(pubBuf.length > 10000, 'MP3 unexpectedly small');
  assert.ok(pubBuf.equals(prevBuf), 'public and static-preview MP3 differ');
  const hasId3 = pubBuf.subarray(0, 3).toString('ascii') === 'ID3';
  const hasMpegSync = pubBuf[0] === 0xff && (pubBuf[1] & 0xe0) === 0xe0;
  assert.ok(hasId3 || hasMpegSync, 'MP3 missing valid ID3 or MPEG frame sync header');

  // Verify server.mjs serves the MP3 as audio/mpeg
  const { Writable } = await import('node:stream');
  const handler = createRequestHandler();
  const resObj = await new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = 'GET';
    req.url = '/assets/demo/sarvam-aditi-eye-break-prerecorded.mp3';
    req.headers = {};
    req.socket = { remoteAddress: '127.0.0.1' };
    let status = 0;
    let headers = {};
    const chunks = [];
    const res = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        cb();
      },
    });
    res.writeHead = (code, hdrs) => {
      status = code;
      headers = hdrs || {};
    };
    res.on('finish', () => {
      resolve({ status, headers, body: Buffer.concat(chunks) });
    });
    handler(req, res);
  });
  assert.equal(resObj.status, 200);
  assert.equal(resObj.headers['Content-Type'] || resObj.headers['content-type'], 'audio/mpeg');
  assert.equal(resObj.body.length, pubBuf.length);

  // Verify UI labeling and sw.js precache in both public and static preview
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="btn-play-aditi"/);
    assert.match(html, /id="eye-break-clip-select"/);
    assert.match(html, /prerecorded-demo-audio \(static MP3, not dynamic TTS\)/);
  }
  const swPub = fs.readFileSync('BWellnessCoach/public/sw.js', 'utf8');
  const swPrev = fs.readFileSync('BWellnessCoach-static-preview/sw.js', 'utf8');
  assert.equal(swPub, swPrev);
  assert.match(swPub, /sarvam-aditi-eye-break-prerecorded\.mp3/);
});
