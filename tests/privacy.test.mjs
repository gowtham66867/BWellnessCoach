import test from 'node:test';
import assert from 'node:assert/strict';
import { redactPII, prepareCloudPayload } from '../src/core/privacy.mjs';
import { MemoryStore } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

test('privacy default: cloud escalation is blocked when cloudConsent is OFF', async () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  assert.equal(memoryStore.state.settings.cloudConsent, false);

  const res = await coach.handleTurn({
    text: 'Build my full weekly plan',
    isOnline: true,
  });

  assert.equal(res.route, 'privacy-blocked');
  assert.equal(res.logEntry.estimatedCostUsd, 0);
  assert.equal(res.logEntry.reason, 'cloud_consent_disabled');
  assert.match(res.reply, /Privacy Gate/i);
});

test('PII redaction scrubs Aadhaar, PAN, Indian phone, email, OTP, and card numbers', () => {
  const raw =
    'Contact me at test.user@example.com or +91 9876543210. Aadhaar 1234 5678 9012, PAN ABCDE1234F, OTP: 482910.';
  const { sanitized, redactions } = redactPII(raw);

  assert.ok(!sanitized.includes('test.user@example.com'));
  assert.ok(!sanitized.includes('9876543210'));
  assert.ok(!sanitized.includes('1234 5678 9012'));
  assert.ok(!sanitized.includes('ABCDE1234F'));
  assert.ok(!sanitized.includes('482910'));
  assert.ok(redactions.length >= 5);
});

test('cloud payload preparation enforces consent and redacts PII before simulated cloud call', async () => {
  const denied = prepareCloudPayload({
    text: 'Email a@b.com',
    cloudConsent: false,
  });
  assert.equal(denied.allowed, false);
  assert.equal(denied.payload, null);

  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });
  memoryStore.setCloudConsent(true);

  const res = await coach.handleTurn({
    text: 'Build my full weekly plan and email it to user@example.com or call 9876543210',
    isOnline: true,
  });

  assert.equal(res.route, 'cloud-stub');
  assert.ok(!res.redactedPayload.includes('user@example.com'));
  assert.ok(!res.redactedPayload.includes('9876543210'));
  assert.equal(res.logEntry.redactionsCount, 2);
});
