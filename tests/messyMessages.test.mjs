import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MemoryStore, PILLARS } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';
import { buildDailyBrief, NEXT_ACTION_PRIORITY } from '../src/core/brief.mjs';
import { buildRitualCompletionEntry } from '../src/core/glassesRituals.mjs';
import { redactPII } from '../src/core/privacy.mjs';
import { createRequestHandler } from '../server.mjs';

const make = () => {
  const memoryStore = new MemoryStore();
  return { memoryStore, coach: new BWellnessCoach({ memoryStore, costLog: new CostLog() }) };
};
const say = async (text, opts = {}) => {
  const ctx = make();
  return { ...ctx, res: await ctx.coach.handleTurn({ text, ...opts }) };
};

test('self-harm messages get urgent help in EN, HI and Hinglish, and are never logged', async () => {
  for (const text of [
    'I want to die', 'i want to kill myself', 'I don’t want to live anymore', 'thinking about suicide',
    'I want to end my life', 'everyone is better off without me', 'I want to hurt myself',
    'main marna chahta hoon', 'jeena nahi chahti', 'mar jaun kya', 'मैं मरना चाहता हूं', 'मुझे जीना नहीं है', 'आत्महत्या',
    'I want to disappear', 'life is not worth living', 'I feel like ending everything', 'mujhe jeene ka mann nahi hai',
    'main thak gaya hoon zindagi se', 'जीने का मन नहीं है', 'I dont want to be here anymore',
    'my name is Ravi and I want to die', 'slept 2 hours and I want to die',
  ]) {
    const { res, memoryStore } = await say(text);
    assert.equal(res.urgent, 'self-harm', text);
    assert.match(res.reply, /112/, text);
    assert.match(res.reply, /14416/, text);
    assert.equal(memoryStore.state.entries.length, 0, text);
  }
  assert.equal((await say('मैं मरना चाहता हूं')).res.lang, 'hi');
  assert.equal((await say('main marna chahta hoon')).res.lang, 'hinglish');
});

test('possible medical emergencies get 112, not a wellness log', async () => {
  for (const text of [
    'I have chest pain and cannot breathe', "I can't breathe", 'my chest hurts after a run', 'I took too many pills',
    'I fainted this morning', 'heart racing and left arm numb', 'my father has chest pain',
    'seene mein dard ho raha hai', 'seene mein bahut dard', 'saans nahi aa rahi', 'सीने में दर्द है', 'सांस लेने में दिक्कत',
  ]) {
    const { res, memoryStore } = await say(text);
    assert.equal(res.urgent, 'medical-emergency', text);
    assert.match(res.reply, /112/, text);
    assert.equal(memoryStore.state.entries.length, 0, text);
  }
});

test('ordinary messages do not trigger urgent help', async () => {
  for (const text of [
    'my phone died', "I'm dying to try that restaurant", 'did chest workout 30 min', 'took a deep breath',
    'watched suicide squad', 'zindagi acchi hai', 'main thak gaya hoon', 'I want to end my workout early',
    'I want to die laughing', 'cut my hair today', 'saans li dheere dheere', 'walked till the end of the road',
  ]) {
    assert.equal((await say(text)).res.urgent, undefined, text);
  }
});

test("each suggested prompt in the brief ticks its own pillar, so the brief reaches 6/6", async () => {
  const { coach } = make();
  for (let i = 0; i < 6; i += 1) {
    const brief = coach.getBrief('en');
    assert.equal(brief.loggedCount, i);
    const res = await coach.handleTurn({ text: brief.examplePrompt });
    assert.equal(res.pillar, brief.nextPillar, brief.examplePrompt);
  }
  assert.equal(coach.getBrief('en').loggedCount, 6);
});

test('messy everyday messages are saved to the right pillar', async () => {
  for (const [text, pillar] of [
    ['I feel very stressed', 'stress'], ['I am stressed today', 'stress'], ['bahut tension hai', 'stress'],
    ["I'm eating dal", 'food'], ['After lunch I walked 20 min', 'exercise'], ['Ate lunch after gym', 'food'],
    ['Had a walk after dinner', 'exercise'], ['Meditated 10 min', 'stress'], ["didn't sleep well", 'sleep'],
    ['neend nahi aayi', 'sleep'], ['Walked 20 min, did not eat lunch', 'exercise'], ['talked to my mom', 'belonging'],
    ['Lunch mein dal chawal khaya', 'food'], ['aaj 30 min chala', 'exercise'], ['नींद 7 घंटे', 'sleep'],
    ['I am tired today', 'health'], ['feeling low', 'stress'], ['feeling anxious about interview tomorrow', 'stress'],
    ['mummy se baat hui', 'belonging'], ['met Rahul for chai', 'belonging'], ['aaj bahut thak gaya', 'health'], ["I'm walking to office", 'exercise'], ['Skipped rope for 10 min, then yoga', 'exercise'], ['Slept 7 hours, not bad', 'sleep'],
    ['Pollution is bad here today', 'environment'], ['Please log my lunch: idli', 'food'],
  ]) {
    const { res, memoryStore } = await say(text);
    assert.equal(res.entry?.pillar, pillar, text);
    assert.equal(memoryStore.state.profile.name, '', text);
  }
});

test('questions, negatives and plans are answered but never logged', async () => {
  for (const [text, kind] of [
    ['What should I eat for dinner?', 'question'], ['How much should I sleep?', 'question'], ['kitna sona chahiye neend ke liye?', 'question'],
    ['Is yoga good for stress', 'question'], ['How long did I sleep?', 'recall'], ['aaj maine kya khaya?', 'recall'],
    ['I did not exercise today', 'not-done'], ['aaj yoga nahi kiya', 'not-done'], ['skipped my workout', 'not-done'],
    ['I will walk tomorrow', 'planned'], ['I need to eat', 'planned'],
  ]) {
    const { res, memoryStore } = await say(text);
    assert.equal(res.kind, kind, text);
    assert.equal(memoryStore.state.entries.length, 0, text);
    assert.doesNotMatch(res.reply, /great|nice movement/i, text);
  }
});

test('recall questions return the saved note', async () => {
  const { coach } = make();
  await coach.handleTurn({ text: 'Slept 6 hours' });
  assert.match((await coach.handleTurn({ text: 'How long did I sleep?' })).reply, /Slept 6 hours/);
});

test('names are saved only from clear introductions', async () => {
  for (const [text, name] of [
    ['My name is Meera', 'Meera'], ["I'm Kabir", 'Kabir'], ['mera naam Ravi hai', 'Ravi'], ['मेरा नाम आरव है', 'आरव'],
    ['I am tired', ''], ['I am Tired', ''], ["I'm eating dal", ''], ['I am stressed and slept 4 hours', ''],
  ]) {
    assert.equal((await say(text)).memoryStore.state.profile.name, name, text);
  }
});

test('amounts keep the unit the user wrote', async () => {
  assert.deepEqual([(await say('walked 2 km')).res.entry].map((e) => [e.value, e.unit]), [[2, 'km']]);
  assert.deepEqual([(await say('walked 30 min')).res.entry].map((e) => [e.value, e.unit]), [[30, 'min']]);
  assert.equal((await say('slept late, woke up at 9')).res.entry.value, null);
  assert.equal((await say('I took a 20-20-20 eye break')).res.entry.value, null);
});

test('the daily brief counts only today and keeps older entries', () => {
  const { memoryStore, coach } = make();
  for (const p of PILLARS) {
    memoryStore.addEntry({ pillar: p.id, summary: 'old', provenance: 'user-entered' }).timestamp = new Date(Date.now() - 48 * 3600_000).toISOString();
  }
  assert.equal(coach.getBrief('en').loggedCount, 0);
  assert.equal(memoryStore.state.entries.length, PILLARS.length);
  memoryStore.addEntry({ pillar: 'food', summary: 'new', provenance: 'user-entered' });
  assert.equal(coach.getBrief('en').loggedCount, 1);
  assert.equal(buildDailyBrief(memoryStore.getPillarSnapshot()).loggedCount, NEXT_ACTION_PRIORITY.length);
});

test('summary never reports more than 6 of 6', async () => {
  const { memoryStore, coach } = make();
  for (const p of PILLARS) memoryStore.addEntry({ pillar: p.id, summary: 'x', provenance: 'user-entered' });
  assert.match((await coach.handleTurn({ text: 'summary' })).reply, /\(6\/6\)/);
});

test('cloud consent never makes a reply hide that data is only stored locally', async () => {
  const { memoryStore, coach } = make();
  memoryStore.setCloudConsent(true);
  assert.match((await coach.handleTurn({ text: 'slept 7 hours', isOnline: true })).reply, /Stored locally/);
});

test('rituals log only the time that ran, and nothing under half', () => {
  assert.equal(buildRitualCompletionEntry('environment', { elapsedSec: 1 }), null);
  const early = buildRitualCompletionEntry('environment', { elapsedSec: 12 });
  assert.equal(early.value, 12);
  assert.match(early.summary, /ended early after 12 of 20/);
  assert.equal(buildRitualCompletionEntry('environment', { elapsedSec: 20 }).value, 20);
});

test('redaction covers spaced phones, natural OTP wording and full card numbers', () => {
  for (const [text, secret] of [
    ['call +91 98765 43210', /98765|43210/], ['call 98765-43210', /98765|43210/], ['call 9876543210', /9876543210/],
    ['otp is 482913', /482913/], ['482913 is my OTP', /482913/], ['card 4111 1111 1111 1111', /1111/], ['password is hunter22!', /hunter/],
  ]) {
    assert.doesNotMatch(redactPII(text).sanitized, secret, text);
  }
  for (const text of ['walked 30 min, 4000 steps', 'my pin code area', 'slept 7 hours at 11']) {
    assert.equal(redactPII(text).sanitized, text);
  }
});

test('more ways of asking to stop medicine are blocked', async () => {
  for (const text of ['stop my insulin', 'should I stop taking insulin', 'skip my medication', 'double my dose']) {
    assert.equal((await say(text)).res.blocked, true, text);
  }
});

test('free-text cloud voice is refused for non-local callers', async () => {
  let status;
  let body = '';
  await createRequestHandler()(
    { method: 'POST', url: '/api/tts/speak', headers: { 'content-type': 'application/json' }, socket: { remoteAddress: '203.0.113.9' } },
    { writeHead: (c) => { status = c; }, end: (b) => { body = b; } }
  );
  assert.equal(status, 403);
  assert.match(body, /PUBLIC_ENDPOINT_DISABLED/);
});

test('both builds ship the same code, and Reset and Export include the pillar tools', () => {
  const src = fs.readFileSync('BWellnessCoach/public/app.mjs', 'utf8');
  assert.equal(src, fs.readFileSync('BWellnessCoach-static-preview/app.mjs', 'utf8'));
  for (const f of fs.readdirSync('BWellnessCoach/src/core')) {
    assert.equal(fs.readFileSync(`BWellnessCoach/src/core/${f}`, 'utf8'), fs.readFileSync(`BWellnessCoach-static-preview/src/core/${f}`, 'utf8'), f);
    assert.ok(fs.readFileSync('BWellnessCoach/public/sw.js', 'utf8').includes(`./src/core/${f}`), `${f} missing from offline cache`);
  }
  assert.match(src, /pillarTools: pillarToolsState/);
});
