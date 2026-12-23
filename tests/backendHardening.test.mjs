import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { BoundedRateLimiter, ConcurrencyBulkhead } from '../src/server/hardening.mjs';
import { synthesizeAllowlistedDemoSpeech } from '../src/server/geminiTtsAdapter.mjs';
import { createRequestHandler } from '../server.mjs';

function invokeHandler(handler, { method = 'GET', url = '/', headers = {}, body = '', remoteAddress = '127.0.0.1' } = {}) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = headers;
    req.socket = { remoteAddress };

    let status = 0;
    let respHeaders = {};
    const chunks = [];
    const res = {
      writeHead(code, hdrs = {}) {
        status = code;
        respHeaders = hdrs;
      },
      end(chunk) {
        if (chunk !== undefined) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        resolve({ status, headers: respHeaders, body: Buffer.concat(chunks).toString('utf8') });
      },
    };

    handler(req, res);
    if (body) req.emit('data', body);
    req.emit('end');
  });
}

test('BoundedRateLimiter enforces per-key limits and caps memory via oldest-key eviction', () => {
  const rl = new BoundedRateLimiter({ windowMs: 60_000, maxRequests: 2, maxKeys: 3 });
  assert.equal(rl.check('ip-1', 1000).allowed, true);
  assert.equal(rl.check('ip-1', 1001).allowed, true);
  const blocked = rl.check('ip-1', 1002);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  // Add more distinct IPs beyond maxKeys -> size never exceeds 3
  rl.check('ip-2', 1003);
  rl.check('ip-3', 1004);
  rl.check('ip-4', 1005);
  assert.equal(rl.size(), 3);
});

test('POST /api/tts/demo enforces 415 Content-Type, 413 Payload Too Large, and 429 Rate Limit', async () => {
  const handler = createRequestHandler({
    rateLimiter: new BoundedRateLimiter({ windowMs: 60_000, maxRequests: 2, maxKeys: 100 }),
    maxBodyBytes: 64,
    ttsFetchImpl: async () => {
      throw new Error('Should not be called');
    },
  });

  // 1. 415 Unsupported Media Type
  const r415 = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/tts/demo',
    headers: { 'content-type': 'text/plain' },
    body: 'hello',
  });
  assert.equal(r415.status, 415);
  assert.match(r415.body, /UNSUPPORTED_MEDIA_TYPE/);

  // 2. 413 Payload Too Large
  const r413 = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/tts/demo',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pad: 'x'.repeat(100) }),
    remoteAddress: '10.0.0.1',
  });
  assert.equal(r413.status, 413);
  assert.match(r413.body, /PAYLOAD_TOO_LARGE/);

  // 3. 429 Rate Limited after exceeding 2 requests from same IP
  const r1 = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/tts/demo',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ demoId: 'screen-break-hinglish', cloudVoiceConsent: false }),
    remoteAddress: '10.0.0.2',
  });
  assert.equal(r1.status, 403);
  const r2 = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/tts/demo',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ demoId: 'screen-break-hinglish', cloudVoiceConsent: false }),
    remoteAddress: '10.0.0.2',
  });
  assert.equal(r2.status, 403);
  const r3 = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/tts/demo',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ demoId: 'screen-break-hinglish', cloudVoiceConsent: false }),
    remoteAddress: '10.0.0.2',
  });
  assert.equal(r3.status, 429);
  assert.ok(Number(r3.headers['Retry-After']) >= 1);
  assert.match(r3.body, /RATE_LIMITED/);
});

test('POST /api/tts/demo returns 503 OVERLOADED when concurrency bulkhead is full', async () => {
  const bulkhead = new ConcurrencyBulkhead({ maxInFlight: 1 });
  assert.equal(bulkhead.tryAcquire(), true); // saturate bulkhead

  const handler = createRequestHandler({
    bulkhead,
    ttsFetchImpl: async () => {
      throw new Error('Should not be called');
    },
  });

  const res = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/tts/demo',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ demoId: 'screen-break-hinglish', cloudVoiceConsent: true }),
  });
  bulkhead.release();

  assert.equal(res.status, 503);
  assert.match(res.body, /OVERLOADED/);
});

test('synthesizeAllowlistedDemoSpeech aborts and returns 504 UPSTREAM_TIMEOUT when upstream hangs', async () => {
  const hangingFetch = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  const res = await synthesizeAllowlistedDemoSpeech({
    demoId: 'screen-break-hinglish',
    cloudVoiceConsent: true,
    apiKey: 'FAKE_TIMEOUT_KEY',
    timeoutMs: 25,
    fetchImpl: hangingFetch,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 504);
  assert.equal(res.code, 'UPSTREAM_TIMEOUT');
  assert.ok(!res.error.includes('FAKE_TIMEOUT_KEY'));
});

test('/healthz and /readyz return 200 JSON with security headers and never leak secrets', async () => {
  const handler = createRequestHandler();

  for (const path of ['/healthz', '/readyz']) {
    const res = await invokeHandler(handler, { method: 'GET', url: path });
    assert.equal(res.status, 200);
    assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
    assert.equal(res.headers['X-Frame-Options'], 'DENY');
    assert.equal(res.headers['Referrer-Policy'], 'no-referrer');
    assert.ok(res.headers['X-Request-Id']);
    const data = JSON.parse(res.body);
    assert.equal(data.status, 'ok');
    assert.equal(typeof data.ttsConfigured, 'boolean');
    assert.equal(data.apiKey, undefined);
  }
});
