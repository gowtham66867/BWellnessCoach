import test from 'node:test';
import assert from 'node:assert/strict';
import { createMealDraft, formatConfirmedMealSummary } from '../src/core/mealCheckIn.mjs';
import { MemoryStore } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

test('mixed known and unknown foods remain explicitly incomplete', () => {
  for (const input of ['rice, unknown', 'rice and not sure', 'rice; pata nahi']) {
    const draft = createMealDraft({ itemsText: input });
    assert.equal(draft.valid, true);
    assert.deepEqual(draft.foods, ['rice']);
    assert.equal(draft.hasUnknownFoods, true);
    assert.ok(draft.unknowns.some((u) => /some foods are unknown/i.test(u)));
    assert.match(formatConfirmedMealSummary(draft), /some foods unknown/i);
  }
});

test('known-only and unknown-only inputs retain existing behavior', () => {
  const known = createMealDraft({ itemsText: 'rice, dal' });
  assert.equal(known.hasUnknownFoods, false);
  assert.doesNotMatch(formatConfirmedMealSummary(known), /some foods unknown/i);
  assert.equal(createMealDraft({ itemsText: 'unknown' }).valid, false);
});

test('confirmed entry retains explicit incompleteness', () => {
  const memoryStore = new MemoryStore();
  const coach = new BWellnessCoach({ memoryStore, costLog: new CostLog() });
  const draft = createMealDraft({ itemsText: 'rice, unknown' });
  const result = coach.confirmMealCheckIn(draft, { isOnline: false });
  assert.match(result.entry.summary, /rice.*some foods unknown/i);
  assert.equal(result.entry.value, 1);
});

