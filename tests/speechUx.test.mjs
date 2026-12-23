import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatForSpeech,
  selectLocalTtsVoice,
  SpeechController,
  MicRecognitionController,
} from '../src/core/speech.mjs';
import { MemoryStore } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

test('formatForSpeech strips technical provenance jargon while keeping natural speech', () => {
  const s1 = formatForSpeech(
    'Honest check: Your heart rate (BPM) is currently unavailable (provenance: unavailable-hardware). B by Lenskart glasses have camera, microphones, and speakers.'
  );
  assert.ok(!/provenance/i.test(s1));
  assert.ok(!/unavailable-hardware/i.test(s1));
  assert.match(s1, /heart rate \(BPM\) is currently unavailable\./);

  const s2 = formatForSpeech(
    '[STUB: Simulated Cloud — Redacted Payload] Synthesized 6-pillar weekly plan. (स्रोत: camera-ocr-stub)'
  );
  assert.ok(!/STUB/i.test(s2));
  assert.ok(!/स्रोत/.test(s2));
  assert.ok(!/camera-ocr-stub/.test(s2));
  assert.match(s2, /Synthesized 6-pillar weekly plan\./);
});

test('SpeechController uses only localService=true voices and falls back to text if none exist', () => {
  const networkOnlySynth = {
    getVoices: () => [{ name: 'Google Cloud Network Voice', lang: 'en-IN', localService: false }],
    cancel() {},
    speak() {
      throw new Error('Should NOT speak through a network voice');
    },
  };

  assert.equal(selectLocalTtsVoice(networkOnlySynth, 'en-IN'), null);

  const ctrlNetOnly = new SpeechController({
    synth: networkOnlySynth,
    createUtterance: (text) => ({ text }),
  });
  const resNetOnly = ctrlNetOnly.speakText('Your sleep was logged.', 'en');
  assert.equal(resNetOnly.spoken, false);
  assert.equal(resNetOnly.reason, 'no_local_voice');

  const emptyVoicesSynth = {
    getVoices: () => [],
    cancel() {},
    speak() {
      throw new Error('Should NOT speak when no localService voice is reported');
    },
  };
  const ctrlEmpty = new SpeechController({
    synth: emptyVoicesSynth,
    createUtterance: (text) => ({ text }),
  });
  assert.equal(ctrlEmpty.speakText('Hello', 'en').reason, 'no_local_voice');
});

test('SpeechController cancels prior speech and prevents TTS/audio overlap with localService voice', async () => {
  let cancelCount = 0;
  const spoken = [];
  const localVoice = { name: 'Rishi Local', lang: 'en-IN', localService: true };
  const fakeSynth = {
    getVoices: () => [
      { name: 'Network Voice', lang: 'en-IN', localService: false },
      localVoice,
    ],
    cancel() {
      cancelCount += 1;
    },
    speak(utter) {
      spoken.push({ text: utter.text, voice: utter.voice });
    },
  };

  const audioInstances = [];
  const fakeCreateAudio = (url) => {
    const inst = {
      url,
      paused: false,
      currentTime: 5,
      async play() {
        this.paused = false;
      },
      pause() {
        this.paused = true;
      },
    };
    audioInstances.push(inst);
    return inst;
  };

  const ctrl = new SpeechController({
    synth: fakeSynth,
    createUtterance: (text) => ({ text }),
    createAudio: fakeCreateAudio,
  });

  // Speak two replies back-to-back -> must cancel before each and pick localService voice
  ctrl.speakText('First reply (provenance: voice-logged)', 'en');
  ctrl.speakText('Second reply (provenance: user-entered)', 'en');
  assert.equal(cancelCount, 2);
  assert.equal(spoken.length, 2);
  assert.equal(spoken[0].text, 'First reply');
  assert.equal(spoken[0].voice, localVoice);
  assert.equal(spoken[1].text, 'Second reply');
  assert.equal(spoken[1].voice, localVoice);

  // Playing prerecorded Fola WAV must cancel TTS first
  await ctrl.playAudioUrl('/assets/demo/fola-screen-break-prerecorded.wav', 'Fola Demo');
  assert.equal(cancelCount, 3);
  assert.equal(audioInstances.length, 1);
  assert.equal(audioInstances[0].paused, false);

  // Speaking a new reply must pause/reset the active audio clip
  ctrl.speakText('Third reply', 'en');
  assert.equal(audioInstances[0].paused, true);
  assert.equal(audioInstances[0].currentTime, 0);

  // Mute stops all and suppresses subsequent TTS
  ctrl.setMuted(true);
  const mutedRes = ctrl.speakText('Should not speak while muted', 'en');
  assert.equal(mutedRes.spoken, false);
  assert.equal(mutedRes.reason, 'muted');
});

test('MicRecognitionController defaults OFF, never starts before consent, and handles missing support', () => {
  let ctorCalls = 0;
  let startCalls = 0;
  let stopCalls = 0;

  class FakeSpeechRec {
    constructor() {
      ctorCalls += 1;
    }
    start() {
      startCalls += 1;
      if (this.onstart) this.onstart();
    }
    stop() {
      stopCalls += 1;
      if (this.onend) this.onend();
    }
  }

  const mic = new MicRecognitionController({
    getSpeechRecCtor: () => FakeSpeechRec,
    isSecureContext: () => true,
  });

  // 1. Default OFF: must not instantiate or start recognizer
  assert.equal(mic.perSessionConsent, false);
  const rBefore = mic.start({ locale: 'en-IN' });
  assert.equal(rBefore.started, false);
  assert.equal(rBefore.reason, 'mic_consent_off');
  assert.equal(ctorCalls, 0);
  assert.equal(startCalls, 0);

  // 2. Missing support fallback
  const micUnsupported = new MicRecognitionController({
    getSpeechRecCtor: () => null,
    isSecureContext: () => true,
  });
  micUnsupported.setPerSessionConsent(true);
  const rUnsupported = micUnsupported.start({ locale: 'en-IN' });
  assert.equal(rUnsupported.started, false);
  assert.equal(rUnsupported.reason, 'speech_recognition_unsupported');

  // 3. Explicit per-session consent allows start, and revoking consent stops it
  mic.setPerSessionConsent(true);
  const rAfter = mic.start({ locale: 'en-IN' });
  assert.equal(rAfter.started, true);
  assert.equal(ctorCalls, 1);
  assert.equal(startCalls, 1);

  mic.setPerSessionConsent(false);
  assert.equal(stopCalls, 1);
});

test('regression: Screen fixture never promises future sync and speaks concise tip without save/provenance boilerplate', async () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  const res = await coach.handleTurn({
    text: 'I took a 20-20-20 eye break after laptop work',
    inputMode: 'text',
    isOnline: true,
  });

  // Visible reply must keep provenance and never promise actual future sync
  assert.match(res.reply, /provenance: user-entered/);
  assert.doesNotMatch(res.reply, /will sync/i);
  assert.match(res.reply, /Stored locally; cloud sync is simulated\/unavailable/i);

  // Spoken output must be concise and natural (no save/provenance/sync boilerplate)
  const spoken = formatForSpeech(res.reply);
  assert.equal(
    spoken,
    'Eye wellness tip: follow the 20-20-20 rule — look 20 feet away for 20 seconds every 20 minutes.'
  );
});
