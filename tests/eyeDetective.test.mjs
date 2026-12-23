import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAgent } from '../eval/agent-eval.mjs';
import { detectUrgentHelp } from '../src/core/urgentHelp.mjs';
import {
  TRIAL_DAYS, chanceOf, createSampleTrial, createTrial, familyDue, familyMember, makeSchedule, optometristSummary,
  parseEyeCommand, resultReply, saveBlinkSession, saveScore, trialResult, trialStatus,
} from '../src/core/eyeDetective.mjs';

const day = (n) => new Date(2026, 11, 1 + n, 20);
function run(scoreFor, { skipSessions = [] } = {}) {
  const t = createTrial({ now: day(0) });
  for (let i = 0; i < TRIAL_DAYS; i += 1) {
    if (t.schedule[i] === 'blink' && !skipSessions.includes(i)) saveBlinkSession(t, day(i));
    const s = scoreFor(t.schedule[i], i);
    if (s !== null) saveScore(t, s, day(i));
  }
  return t;
}

test('every schedule has 7 blink and 7 skip days, one of each per pair', () => {
  for (let k = 0; k < 200; k += 1) {
    const s = makeSchedule();
    for (let i = 0; i < 14; i += 2) assert.notEqual(s[i], s[i + 1]);
  }
});

test('days count by the calendar, across months and years', () => {
  const t = createTrial({ now: new Date(2026, 11, 25, 23, 59) });
  assert.equal(trialStatus(t, new Date(2026, 11, 26, 0, 1)).day, 2);
  assert.equal(trialStatus(t, new Date(2027, 0, 7)).state, 'running');
  assert.equal(trialStatus(t, new Date(2027, 0, 8)).state, 'done');
});

test('a clear benefit is reported, and no result is given before the end', () => {
  const t = run((d) => (d === 'blink' ? 3 : 6));
  assert.equal(trialResult(t, { now: day(14) }).verdict, 'helped');
  const early = createTrial({ now: day(0) });
  saveScore(early, 9, day(0));
  assert.equal(trialResult(early, { now: day(3) }).verdict, 'too-early');
});

test('no difference and high scores suggest an eye test; low scores do not', () => {
  const high = trialResult(run(() => 7), { now: day(14) });
  assert.equal(high.verdict, 'no-clear-difference');
  assert.equal(high.suggestEyeTest, true);
  const low = trialResult(run(() => 2), { now: day(14), lastEyeTest: { year: 2026, month: 9 } });
  assert.equal(low.suggestEyeTest, false);
  assert.match(resultReply(low), /nothing you need to do/);
});

test('missed days are left out, and too few days gives no verdict', () => {
  const t = run((d) => (d === 'blink' ? 1 : 9));
  t.sessions = {};
  const r = trialResult(t, { now: day(14) });
  assert.equal(r.verdict, 'too-early');
  assert.equal(r.blinkDays, 0);
  assert.match(resultReply(r), /can't tell/);
});

test('random scores rarely look like a benefit (false alarms at or under 10%)', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let hits = 0;
  for (let k = 0; k < 400; k += 1) if (trialResult(run(() => Math.floor(rnd() * 11)), { now: day(14) }).verdict === 'helped') hits += 1;
  assert.ok(hits / 400 <= 0.13, `false alarms ${hits}/400`);
  assert.equal(chanceOf([1, 1], [9, 9]), 1 / 6);
});

test('only whole scores from 0 to 10 are saved', () => {
  const t = createTrial({ now: day(0) });
  for (const bad of [-1, 11, 4.5, NaN]) assert.equal(saveScore(t, bad, day(0)), false);
  assert.equal(saveScore(t, 0, day(0)), true);
});

test('replies and summary never name a condition, and samples are labelled', () => {
  for (const kind of ['helped', 'no-help']) {
    const t = createSampleTrial(kind);
    const r = trialResult(t);
    assert.equal(r.verdict, kind === 'helped' ? 'helped' : 'no-clear-difference');
    const all = `${resultReply(r)} ${optometristSummary(t)}`;
    assert.doesNotMatch(all, /dry eye|syndrome|disease|you have a/i);
    assert.match(optometristSummary(t), /^SAMPLE DATA/);
    assert.match(optometristSummary(t), /not a diagnosis/);
  }
});

test('the summary leaves out the name and family', async () => {
  const { agent, memoryStore } = makeAgent();
  await agent.handle({ text: 'My name is Meera' });
  await agent.handle({ text: "Amma's last eye test was in March 2024" });
  memoryStore.state.eyeTrial = run(() => 6);
  assert.doesNotMatch(optometristSummary(memoryStore.state.eyeTrial, { now: day(14) }), /Meera|Amma/);
});

test('everyday messages are not mistaken for eye commands or emergencies', () => {
  for (const t of ['my eyes are not tired', 'my dog has tired eyes', 'what causes dry eyes?', 'I slept 6 hours', 'I walked 5 km', 'the sky is blue']) assert.equal(parseEyeCommand(t, { asking: /\?$/.test(t) }), null, t);
  for (const t of ['my eyes are tired', 'camera flash was bright', 'I bought new glass for my eye wear', 'I just can not see the point of this', 'my eyes hurt a little']) assert.equal(detectUrgentHelp(t), null, t);
  for (const t of ['sudden loss of vision', 'I got bleach in my eye', 'achanak dikhna band ho gaya', 'अचानक दिखना बंद हो गया', 'there is a curtain over my vision']) assert.equal(detectUrgentHelp(t)?.kind, 'eye-emergency', t);
});

test('family: names are found, and nobody is nagged after a call', () => {
  assert.equal(familyMember("Amma's last eye test"), 'Amma');
  assert.equal(familyMember("Ravi's eye test was in 2024"), 'Ravi');
  assert.equal(familyMember('My last eye test was in March'), null);
  assert.equal(familyMember("What's my eye test date"), null);
  const list = [{ name: 'Amma', last: { year: 2024, month: 2 }, askedOn: '2026-12-20' }];
  assert.equal(familyDue(list, new Date(2026, 11, 23)).length, 0);
  assert.equal(familyDue(list, new Date(2027, 0, 10)).length, 1);
});

test('nothing in either feature uses the internet', async () => {
  const { agent, sent, memoryStore } = makeAgent();
  memoryStore.setCloudConsent(true);
  for (const text of ['my eyes are tired', 'yes', 'eye score 5', 'why are my eyes tired?', "Papa's last eye test was 2 years ago", 'who in my family needs an eye test?', 'stop eye detective']) await agent.handle({ text });
  assert.equal(sent.length, 0);
  assert.equal(memoryStore.state.eyeTrial, null);
});
