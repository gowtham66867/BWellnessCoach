import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIREBASE_TTS_MODEL,
  FREE_TIER_DATA_NOTICE,
  FREE_TIER_DEMO_PHRASES,
  createFirebaseAiLogicTtsClient,
} from '../src/core/firebaseAiLogicTts.mjs';

test('Firebase AI Logic TTS defaults to disabled/unconfigured and falls back to local voice', async () => {
  const client = createFirebaseAiLogicTtsClient();
  assert.equal(client.isConfigured, false);
  assert.equal(client.appCheckEnforced, true);
  assert.match(client.getStatusText(), /Disabled.*setup needed/i);

  const res = await client.synthesizeFreeTierDemo({
    phraseId: 'screen-break-hinglish',
    voiceName: 'Fola',
    freeTierConsent: true,
  });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'FIREBASE_AI_LOGIC_UNCONFIGURED');
  assert.equal(res.useLocalFallback, true);
});

test('Firebase AI Logic TTS enforces explicit consent and rejects arbitrary/personal text', async () => {
  let sdkCalls = 0;
  const client = createFirebaseAiLogicTtsClient({
    config: { projectId: 'demo-proj', appId: '1:123:web:abc' },
    appCheckConfigured: true,
    generateSpeechImpl: async () => {
      sdkCalls += 1;
      return { audioData: 'UklGRg==' };
    },
  });
  assert.equal(client.isConfigured, true);

  // 1. Consent OFF -> blocked
  const rOff = await client.synthesizeFreeTierDemo({
    phraseId: 'screen-break-hinglish',
    freeTierConsent: false,
  });
  assert.equal(rOff.ok, false);
  assert.equal(rOff.code, 'FREE_TIER_CONSENT_OFF');
  assert.equal(rOff.useLocalFallback, true);

  // 2. Personal wellness input / arbitrary text -> blocked
  const rPersonal = await client.synthesizeFreeTierDemo({
    phraseId: 'screen-break-hinglish',
    arbitraryText: 'My blood sugar is 140 and I slept 5 hours',
    freeTierConsent: true,
  });
  assert.equal(rPersonal.ok, false);
  assert.equal(rPersonal.code, 'ARBITRARY_TEXT_FORBIDDEN');
  assert.equal(rPersonal.useLocalFallback, true);

  // 3. Unknown phraseId -> blocked
  const rUnknown = await client.synthesizeFreeTierDemo({
    phraseId: 'coach-dynamic-reply',
    freeTierConsent: true,
  });
  assert.equal(rUnknown.ok, false);
  assert.equal(rUnknown.code, 'PHRASE_NOT_WHITELISTED');
  assert.equal(rUnknown.useLocalFallback, true);

  assert.equal(sdkCalls, 0);
});

test('Firebase AI Logic TTS calls mocked SDK with gemini-3.8-flash-tts, exposes no secrets, and falls back on error', async () => {
  let capturedArgs = null;
  const client = createFirebaseAiLogicTtsClient({
    config: { projectId: 'demo-proj', appId: '1:123:web:abc' },
    appCheckConfigured: true,
    generateSpeechImpl: async (args) => {
      capturedArgs = args;
      return { audioData: 'UklGRg==', mimeType: 'audio/wav' };
    },
  });

  const okRes = await client.synthesizeFreeTierDemo({
    phraseId: 'focus-breath-en',
    voiceName: 'Fola',
    freeTierConsent: true,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.model, FIREBASE_TTS_MODEL);
  assert.equal(okRes.provenance, 'firebase-ai-logic-free-tier-demo');
  assert.equal(capturedArgs.model, 'gemini-3.8-flash-tts');
  assert.deepEqual(capturedArgs.responseModalities, ['AUDIO']);
  assert.equal(capturedArgs.text, FREE_TIER_DEMO_PHRASES['focus-breath-en'].text);
  assert.equal(capturedArgs.apiKey, undefined);

  // SDK failure -> local fallback
  const errClient = createFirebaseAiLogicTtsClient({
    config: { projectId: 'demo-proj', appId: '1:123:web:abc' },
    appCheckConfigured: true,
    generateSpeechImpl: async () => {
      throw new Error('Quota exceeded');
    },
  });
  const errRes = await errClient.synthesizeFreeTierDemo({
    phraseId: 'sleep-winddown-hi',
    freeTierConsent: true,
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.code, 'FIREBASE_AI_LOGIC_ERROR');
  assert.equal(errRes.useLocalFallback, true);

  const okTextClient = createFirebaseAiLogicTtsClient({
    config: { projectId: 'demo-proj', appId: '1:123:web:abc' },
    appCheckConfigured: true,
    generateTextImpl: async (args) => {
      capturedArgs = args;
      return { text: 'Take a 20-second pause and blink gently.' };
    },
  });
  const txtRes = await okTextClient.generateFreeTierTextDemo({
    promptId: 'eye-break-reflection',
    freeTierConsent: true,
  });
  assert.equal(txtRes.ok, true);
  assert.equal(txtRes.model, 'gemini-2.5-flash');
  assert.equal(txtRes.provenance, 'firebase-ai-logic-free-tier-text-demo');
  assert.equal(capturedArgs.model, 'gemini-2.5-flash');

  // Text demo blocks arbitrary/personal inputs and falls back when unconfigured or errored
  const unconfTxt = await createFirebaseAiLogicTtsClient().generateFreeTierTextDemo({
    promptId: 'eye-break-reflection',
    freeTierConsent: true,
  });
  assert.equal(unconfTxt.ok, false);
  assert.equal(unconfTxt.code, 'FIREBASE_AI_LOGIC_UNCONFIGURED');
  assert.equal(unconfTxt.useLocalFallback, true);
  assert.ok(unconfTxt.fallbackText);

  const personalTxt = await okTextClient.generateFreeTierTextDemo({
    promptId: 'eye-break-reflection',
    arbitraryText: 'My sleep was 4 hours and my BP is 140/90',
    freeTierConsent: true,
  });
  assert.equal(personalTxt.ok, false);
  assert.equal(personalTxt.code, 'ARBITRARY_TEXT_FORBIDDEN');
  assert.equal(personalTxt.useLocalFallback, true);

  // Verify module source has no SDK import or API key literal and includes Google training notice
  const src = fs.readFileSync('BWellnessCoach/src/core/firebaseAiLogicTts.mjs', 'utf8');
  assert.doesNotMatch(src, /^\s*import\s+.*firebase\/(?:app|ai)/m);
  assert.doesNotMatch(src, /AIza[0-9A-Za-z_-]{20,}/);
  assert.match(FREE_TIER_DATA_NOTICE, /train models.*human annotators/i);
});
