import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MemoryStore, PROVENANCE } from '../src/core/memory.mjs';
import { buildDailyBrief } from '../src/core/brief.mjs';
import { recommendGlassesRitual } from '../src/core/glassesRituals.mjs';
import { formatForSpeech, SpeechController } from '../src/core/speech.mjs';

test('Daily Brief aligns with 6-Pillar Audio Rituals across empty, stress-only, food, duplicate, and legacy-only states', () => {
  // 1. Empty
  const emptyStore = new MemoryStore();
  const bEmpty = buildDailyBrief(emptyStore.getPillarSnapshot(), { lang: 'en' });
  const rEmpty = recommendGlassesRitual({ snapshot: emptyStore.getPillarSnapshot(), hour: 10 });
  assert.equal(bEmpty.loggedCount, 0);
  assert.equal(rEmpty.recordedCount, 0);
  assert.match(bEmpty.text, /0\/6 pillars have local entries/);

  // 2. Stress-only (reproduced v39 bug: previously 0/6 vs 1/6)
  const stressStore = new MemoryStore();
  stressStore.addEntry({
    pillar: 'stress',
    summary: 'Fictional stress check-in',
    provenance: PROVENANCE.USER_ENTERED,
  });
  const bStress = buildDailyBrief(stressStore.getPillarSnapshot(), { lang: 'en' });
  const rStress = recommendGlassesRitual({ snapshot: stressStore.getPillarSnapshot(), hour: 10 });
  assert.equal(bStress.loggedCount, 1);
  assert.equal(rStress.recordedCount, 1);
  assert.match(bStress.text, /1\/6 pillars have local entries/);

  // 3. Food-only
  const foodStore = new MemoryStore();
  foodStore.addEntry({
    pillar: 'food',
    summary: 'Dal chawal lunch',
    provenance: PROVENANCE.USER_ENTERED,
  });
  const bFood = buildDailyBrief(foodStore.getPillarSnapshot(), { lang: 'en' });
  const rFood = recommendGlassesRitual({ snapshot: foodStore.getPillarSnapshot(), hour: 13 });
  assert.equal(bFood.loggedCount, 1);
  assert.equal(rFood.recordedCount, 1);

  // 4. Duplicate same-pillar entries still count as 1/6
  foodStore.addEntry({
    pillar: 'food',
    summary: 'Evening snack',
    provenance: PROVENANCE.USER_ENTERED,
  });
  const bDup = buildDailyBrief(foodStore.getPillarSnapshot(), { lang: 'en' });
  const rDup = recommendGlassesRitual({ snapshot: foodStore.getPillarSnapshot(), hour: 18 });
  assert.equal(bDup.loggedCount, 1);
  assert.equal(rDup.recordedCount, 1);

  // 5. Legacy-only (screen, focus, health) keeps 0/6 core count while preserving legacy records & provenance
  const legacyStore = new MemoryStore();
  legacyStore.addEntry({ pillar: 'screen', summary: 'Eye timer done', provenance: PROVENANCE.APP_TIMER });
  legacyStore.addEntry({ pillar: 'focus', summary: '25m focus', provenance: PROVENANCE.USER_ENTERED });
  legacyStore.addEntry({ pillar: 'health', summary: 'Self-reported HR 72', value: 72, unit: 'heartRate', provenance: PROVENANCE.USER_ENTERED });
  const bLegacy = buildDailyBrief(legacyStore.getPillarSnapshot(), { lang: 'en' });
  const rLegacy = recommendGlassesRitual({ snapshot: legacyStore.getPillarSnapshot(), hour: 14 });
  assert.equal(bLegacy.loggedCount, 0);
  assert.equal(rLegacy.recordedCount, 0);
  assert.equal(legacyStore.state.entries.length, 3);
  assert.equal(legacyStore.state.entries.find((e) => e.pillar === 'screen').provenance, PROVENANCE.APP_TIMER);
  assert.equal(legacyStore.state.entries.find((e) => e.pillar === 'health').provenance, PROVENANCE.USER_ENTERED);
});

test('formatForSpeech converts visual 0/6 and 1/6 counts into natural spoken "0 of 6" without changing visual brief', () => {
  const store = new MemoryStore();
  const brief = buildDailyBrief(store.getPillarSnapshot(), { lang: 'en' });
  assert.match(brief.text, /0\/6 pillars have local entries/);
  const spoken = formatForSpeech(brief.text);
  assert.match(spoken, /0 of 6 pillars have local entries/);
  assert.doesNotMatch(spoken, /0\/6/);
  assert.equal(formatForSpeech('1/6 pillars have local entries.'), '1 of 6 pillars have local entries.');
});

test('SpeechController active audio provenance distinguishes prerecorded Aditi from browser voice and reverts on stop', async () => {
  const states = [];
  let fakeAudio = null;
  const ctrl = new SpeechController({
    synth: { cancel: () => {}, speak: () => {}, getVoices: () => [{ name: 'Rishi', lang: 'en-IN', localService: true }] },
    createAudio: () => {
      fakeAudio = {
        pause() {},
        currentTime: 0,
        play: async () => {},
        onended: null,
        onerror: null,
      };
      return fakeAudio;
    },
    onStateChange: (s) => states.push({ ...s }),
  });

  await ctrl.playAudioUrl('./assets/demo/sarvam-aditi-eye-break-prerecorded.mp3', 'Prerecorded Aditi (Sarvam MP3)');
  assert.equal(ctrl.isSpeaking, true);
  assert.match(ctrl.activeLabel, /Prerecorded Aditi/);
  assert.ok(states.some((s) => s.isSpeaking && /Prerecorded Aditi/.test(s.activeLabel)));

  ctrl.stopAll();
  assert.equal(ctrl.isSpeaking, false);
  assert.equal(ctrl.activeLabel, null);
  assert.equal(states[states.length - 1].isSpeaking, false);

  // Verify app.mjs wires active audio provenance into voiceChip when prerecorded clip plays
  for (const p of ['BWellnessCoach/public/app.mjs', 'BWellnessCoach-static-preview/app.mjs']) {
    const src = fs.readFileSync(p, 'utf8');
    assert.match(src, /updateVoiceChip\(\{ isSpeaking, activeLabel \}\)/);
    assert.match(src, /browser voice idle/);
  }
});
