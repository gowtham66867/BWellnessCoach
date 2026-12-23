import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyBrief, EYE_BREAK_SECONDS } from '../src/core/brief.mjs';
import { MemoryStore, PROVENANCE } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';
import { formatForSpeech } from '../src/core/speech.mjs';

test('buildDailyBrief prioritizes environment eye-break first and aligns with the 6 core health pillars', () => {
  const store = new MemoryStore();
  const brief0 = buildDailyBrief(store.getPillarSnapshot(), { lang: 'en' });

  assert.equal(brief0.loggedCount, 0);
  assert.equal(brief0.total, 6);
  assert.equal(brief0.nextPillar, 'environment');
  assert.equal(brief0.actionType, 'eye-break');
  assert.match(brief0.text, /0\/6 pillars have local entries/);

  // After logging environment, next priority is stress (prompt-input, never auto-logged)
  store.addEntry({
    pillar: 'environment',
    summary: 'Took 20-20-20 optical break',
    provenance: PROVENANCE.USER_ENTERED,
  });
  const brief1 = buildDailyBrief(store.getPillarSnapshot(), { lang: 'hinglish', name: 'Aarav (Demo)' });
  assert.equal(brief1.loggedCount, 1);
  assert.equal(brief1.nextPillar, 'stress');
  assert.equal(brief1.actionType, 'prompt-input');
  assert.match(brief1.text, /^Aarav, /);
  assert.ok(!brief1.text.includes('(Demo)'));
});

test('completeEyeBreak logs under environment (the pillar the brief counts) with app-timer provenance, no sync promise, and clean spoken output', () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  const res = coach.completeEyeBreak({ isOnline: false, lang: 'en' });
  assert.equal(res.route, 'on-device');
  assert.equal(res.provenance, PROVENANCE.APP_TIMER);
  assert.equal(res.entry.pillar, 'environment');
  assert.equal(coach.getBrief('en').loggedCount, 1);
  assert.notEqual(coach.getBrief('en').nextPillar, 'environment');
  assert.equal(res.entry.value, EYE_BREAK_SECONDS);
  assert.equal(res.logEntry.estimatedCostUsd, 0);
  assert.match(res.reply, /provenance: app-timer/);
  assert.doesNotMatch(res.reply, /will sync/i);

  const spoken = formatForSpeech(res.reply);
  assert.ok(!/provenance|app-timer|Stored locally/i.test(spoken));
  assert.match(spoken, /20-second eye-break timer finished/i);
  assert.match(spoken, /cannot verify.*rested your eyes/i);
});

test('coach answers "What should I do next?" locally across EN, HI, and Hinglish', async () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  for (const [prompt, expectedLang] of [
    ['What should I do next?', 'en'],
    ['Ab kya karun?', 'hinglish'],
    ['अब क्या करूं?', 'hi'],
  ]) {
    const res = await coach.handleTurn({ text: prompt, isOnline: false });
    assert.equal(res.route, 'on-device');
    assert.equal(res.lang, expectedLang);
    assert.equal(res.logEntry.estimatedCostUsd, 0);
    assert.ok(res.brief && res.brief.nextPillar === 'environment');
  }
});

test('timer replies state the verification limit in Hindi and Hinglish', () => {
  const coach = new BWellnessCoach({ memoryStore: new MemoryStore(), costLog: new CostLog() });
  const hi = coach.completeEyeBreak({ lang: 'hi', isOnline: false });
  const hinglish = coach.completeEyeBreak({ lang: 'hinglish', isOnline: false });
  assert.match(hi.reply, /टाइमर समाप्त हुआ/);
  assert.match(hi.reply, /सत्यापित नहीं कर सकता/);
  assert.match(hinglish.reply, /timer khatam hua/i);
  assert.match(hinglish.reply, /verify nahi kar sakta/i);
});
