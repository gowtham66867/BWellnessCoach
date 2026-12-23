import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

test('connectivity switching: online -> offline -> online keeps single memory and syncs cleanly', async () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  memoryStore.setCloudConsent(true);

  // 1. Online turn
  const t1 = await coach.handleTurn({
    text: 'My name is Kabir',
    inputMode: 'voice',
    isOnline: true,
  });
  assert.equal(t1.route, 'on-device');

  // 2. Drop offline mid-session: log exercise + ask for weekly plan
  const t2 = await coach.handleTurn({
    text: 'I walked 30 min in the park',
    inputMode: 'voice',
    isOnline: false,
  });
  assert.equal(t2.route, 'on-device');
  assert.equal(t2.entry.synced, false);
  assert.equal(memoryStore.state.pendingSyncQueue.length, 1);

  const t3 = await coach.handleTurn({
    text: 'Build my full weekly plan',
    inputMode: 'voice',
    isOnline: false,
  });
  assert.equal(t3.route, 'offline-fallback');
  assert.match(t3.reply, /Offline Fallback/i);
  assert.match(t3.reply, /1\/6/);

  // 3. Recall memory while still offline
  const t4 = await coach.handleTurn({
    text: 'What do you remember? Give me a summary',
    inputMode: 'voice',
    isOnline: false,
  });
  assert.equal(t4.route, 'on-device');
  assert.match(t4.reply, /Kabir/);
  assert.match(t4.reply, /30 min/);

  // 4. Reconnect online -> flush pending sync queue & escalate deep synthesis to cloud stub
  const flush = memoryStore.flushSyncQueue({ isOnline: true });
  assert.equal(flush.flushed, 1);
  assert.equal(flush.remaining, 0);
  assert.equal(memoryStore.state.entries[0].synced, true);

  const t5 = await coach.handleTurn({
    text: 'Build my full weekly plan',
    inputMode: 'voice',
    isOnline: true,
  });
  assert.equal(t5.route, 'cloud-stub');
  assert.equal(t5.isStub, true);
  assert.match(t5.reply, /STUB: Simulated Cloud/i);
});

test('mid-call cloud failure falls back seamlessly to on-device without losing context', async () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  memoryStore.setCloudConsent(true);
  await coach.handleTurn({ text: 'Slept 6 hours last night', isOnline: true });

  const failedTurn = await coach.handleTurn({
    text: 'Build my full weekly plan',
    isOnline: true,
    forceCloudFailure: true,
  });

  assert.equal(failedTurn.route, 'offline-fallback');
  assert.equal(failedTurn.logEntry.reason, 'cloud_failure_graceful_fallback');
  assert.equal(failedTurn.logEntry.estimatedCostUsd, 0);
  assert.match(failedTurn.reply, /1\/6/);
});
