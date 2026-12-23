import test from 'node:test';
import assert from 'node:assert/strict';
import { MicRecognitionController } from '../src/core/speech.mjs';

test('revoked recognizer callbacks cannot deliver a late transcript or affect a new session', () => {
  const instances = [];
  class FakeRecognition {
    constructor() { instances.push(this); }
    start() {}
    stop() {}
    abort() {}
  }
  const mic = new MicRecognitionController({ getSpeechRecCtor: () => FakeRecognition, isSecureContext: () => true });
  const heard = [];
  mic.setPerSessionConsent(true);
  mic.start({ onResult: value => heard.push(value) });
  const old = instances[0];
  old.onstart();
  mic.setPerSessionConsent(false);
  old.onresult({ results: [[{ transcript: 'revoked fictional result' }]] });
  old.onstart();
  assert.deepEqual(heard, []);
  assert.equal(mic.isListening, false);
  mic.setPerSessionConsent(true);
  mic.start({ onResult: value => heard.push(value) });
  const current = instances[1];
  current.onstart();
  old.onresult({ results: [[{ transcript: 'stale fictional result' }]] });
  old.onend();
  assert.deepEqual(heard, []);
  assert.equal(mic.isListening, true);
  current.onresult({ results: [[{ transcript: 'current fictional result' }]] });
  assert.deepEqual(heard, ['current fictional result']);
});
