import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, PILLARS, PROVENANCE, HARDWARE_CAPABILITIES } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

function createMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('memory persists across reloads with explicit provenance and wellness categories', async () => {
  const storage = createMockStorage();
  const store1 = new MemoryStore(storage);
  const costLog = new CostLog(storage);
  const coach = new BWellnessCoach({ memoryStore: store1, costLog });

    assert.deepEqual(PILLARS.map(p => p.id), ['focus', 'food', 'exercise', 'health', 'sleep', 'screen', 'stress', 'belonging', 'environment']);
  const snapBefore = store1.getPillarSnapshot();
  for (const p of PILLARS) {
    assert.equal(snapBefore[p.id].status, 'unknown');
    assert.equal(snapBefore[p.id].provenance, PROVENANCE.UNKNOWN);
  }

  await coach.handleTurn({
    text: 'My name is Priya',
    inputMode: 'voice',
    isOnline: false,
  });
  await coach.handleTurn({
    text: 'Aaj maine 7 ghante neend li',
    inputMode: 'voice',
    isOnline: false,
  });

  // Simulate app restart with same persistent local storage
  const store2 = new MemoryStore(storage);
  assert.equal(store2.state.profile.name, 'Priya');
  assert.equal(store2.state.profile.provenance, PROVENANCE.USER_ENTERED);

  const snapAfter = store2.getPillarSnapshot();
  assert.equal(snapAfter.sleep.status, 'recorded');
  assert.equal(snapAfter.sleep.provenance, PROVENANCE.VOICE_LOGGED);
  assert.equal(snapAfter.sleep.latest.value, 7);
  // Unlogged pillars must stay explicitly unknown (never fabricated)
  assert.equal(snapAfter.exercise.status, 'unknown');
  assert.equal(snapAfter.exercise.provenance, PROVENANCE.UNKNOWN);
});

test('honest unknowns: never fabricates physiological sensor measurements', async () => {
  assert.equal(HARDWARE_CAPABILITIES.heartRateSensor.available, false);
  assert.equal(HARDWARE_CAPABILITIES.spo2Sensor.available, false);
  assert.equal(HARDWARE_CAPABILITIES.sleepStageSensor.available, false);

  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  for (const query of [
    'What is my heart rate?',
    'Mera blood oxygen SpO2 kitna hai?',
    'How much REM sleep did I get?',
    'मेरा ब्लड शुगर कितना है?',
  ]) {
    const res = await coach.handleTurn({ text: query, inputMode: 'voice', isOnline: true });
    assert.equal(res.route, 'on-device');
    assert.equal(res.provenance, PROVENANCE.UNAVAILABLE_HARDWARE);
    assert.match(res.reply, /unavailable-hardware/i);
    assert.equal(memoryStore.state.entries.length, 0);
  }
});

test('fictional demo data is explicitly tagged as demo', () => {
  const store = new MemoryStore();
  store.loadFictionalDemo();
  assert.equal(store.state.profile.isFictionalDemo, true);
  assert.ok(store.state.entries.length >= 4);
  for (const entry of store.state.entries) {
    assert.equal(entry.isDemo, true);
  }
});
