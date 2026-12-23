import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';
import { detectLanguage } from '../src/core/language.mjs';

test('latency and cost log: local turns are $0.00 and fast; cloud stub records simulated estimate', async () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  memoryStore.setCloudConsent(true);

  const r1 = await coach.handleTurn({ text: 'Aaj maine 25 min focus kiya', isOnline: true });
  const r2 = await coach.handleTurn({ text: 'मेरा सारांश बताइए', isOnline: false });
  const r3 = await coach.handleTurn({
    text: 'Build my full weekly plan',
    isOnline: true,
    simulateCloudDelayMs: 15,
  });

  assert.equal(r1.logEntry.estimatedCostUsd, 0);
  assert.equal(r1.logEntry.costBasis, 'actual-local-zero');
  assert.equal(r1.logEntry.language, 'hinglish');
  assert.ok(r1.logEntry.latencyMs >= 0 && r1.logEntry.latencyMs < 500);

  assert.equal(r2.logEntry.estimatedCostUsd, 0);
  assert.equal(r2.logEntry.language, 'hi');

  assert.equal(r3.logEntry.route, 'cloud-stub');
  assert.equal(r3.logEntry.isStub, true);
  assert.equal(r3.logEntry.costBasis, 'simulated-estimate');
  assert.ok(r3.logEntry.estimatedCostUsd > 0);
  assert.ok(r3.logEntry.tokensIn > 0 && r3.logEntry.tokensOut > 0);
  assert.ok(r3.logEntry.latencyMs >= 10);

  const summary = costLog.summary();
  assert.equal(summary.totalTurns, 3);
  assert.equal(summary.localTurns, 2);
  assert.equal(summary.cloudStubTurns, 1);
  assert.equal(summary.localFirstPct, 67);
  assert.ok(summary.totalEstimatedUsd > 0);
});

test('language detection distinguishes English, Hindi (Devanagari), and Hinglish', () => {
  assert.equal(detectLanguage('I took a 20-20-20 eye break'), 'en');
  assert.equal(detectLanguage('मेरी नींद 7 घंटे थी'), 'hi');
  assert.equal(detectLanguage('Aaj maine 7 ghante neend li aur poha khaya'), 'hinglish');
});
