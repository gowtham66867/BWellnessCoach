import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, PROVENANCE } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

function createMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('historical recall: unknown before logging, recalls 72 bpm with timestamp/provenance after logging (including offline), and never presents it as current', async () => {
  const storage = createMemStorage();
  const memoryStore = new MemoryStore(storage);
  const costLog = new CostLog(storage);
  const coach = new BWellnessCoach({ memoryStore, costLog });

  // 1. Before logging: historical recall says no record exists (never invents a value)
  const before = await coach.handleTurn({
    text: 'What heart rate did I log?',
    inputMode: 'text',
    isOnline: false,
  });
  assert.equal(before.route, 'on-device');
  assert.equal(before.provenance, PROVENANCE.UNKNOWN);
  assert.match(before.reply, /No historical heart rate \(BPM\) reading is logged locally/i);
  assert.equal(before.logEntry.estimatedCostUsd, 0);

  // 2. Log self-reported 72 bpm offline
  const logged = await coach.handleTurn({
    text: 'Log my heart rate 72 bpm from my watch',
    inputMode: 'text',
    isOnline: false,
  });
  assert.equal(logged.route, 'on-device');
  assert.equal(logged.entry.value, 72);
  assert.equal(logged.entry.provenance, PROVENANCE.USER_ENTERED);
  const savedTs = logged.entry.timestamp;

  // 3. Current-measurement query STILL says unavailable-hardware (never conflates past note with current reading)
  const currentQ = await coach.handleTurn({
    text: 'What is my heart rate?',
    inputMode: 'text',
    isOnline: false,
  });
  assert.equal(currentQ.provenance, PROVENANCE.UNAVAILABLE_HARDWARE);
  assert.match(currentQ.reply, /currently unavailable/i);
  assert.doesNotMatch(currentQ.reply, /72/);

  // 4. Historical recall query offline recalls 72, timestamp, provenance, and disclaims current/diagnosis
  const after = await coach.handleTurn({
    text: 'What heart rate did I log?',
    inputMode: 'text',
    isOnline: false,
  });
  assert.equal(after.route, 'on-device');
  assert.equal(after.provenance, PROVENANCE.USER_ENTERED);
  assert.equal(after.historicalEntry.value, 72);
  assert.match(after.reply, /Historical local note \(not a current measurement or diagnosis\)/i);
  assert.match(after.reply, /72/);
  assert.ok(after.reply.includes(savedTs), 'Expected timestamp in historical recall reply');
  assert.match(after.reply, /provenance: user-entered/i);
  assert.equal(after.logEntry.estimatedCostUsd, 0);

  // 5. Hinglish historical recall offline
  const hinglish = await coach.handleTurn({
    text: 'Maine kya heart rate log kiya?',
    inputMode: 'text',
    isOnline: false,
  });
  assert.equal(hinglish.route, 'on-device');
  assert.match(hinglish.reply, /72/);
  assert.match(hinglish.reply, /current measurement ya diagnosis nahi/i);

  // 6. Prior entry preserved (not overwritten or reset)
  assert.equal(memoryStore.state.entries.filter((e) => e.unit === 'heartRate').length, 1);
});
