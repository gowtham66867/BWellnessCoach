import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function loadWorker(source, { fail = false, names = [] } = {}) {
  const handlers = {};
  const deleted = [];
  const requests = [];
  let skipped = 0;
  const caches = {
    open: async () => ({ addAll: async (items) => { requests.push(...items); if (fail) throw new Error('precache failed'); } }),
    keys: async () => names,
    delete: async (name) => { deleted.push(name); return true; },
  };
  const self = {
    location: { href: 'https://example.test/app/sw.js' },
    addEventListener: (type, handler) => { handlers[type] = handler; },
    skipWaiting: async () => { skipped += 1; },
    clients: { claim: async () => {} },
  };
  runInNewContext(source, { self, caches, URL, Request });
  return { handlers, deleted, requests, skipped: () => skipped };
}

function dispatch(handler) {
  let pending;
  handler({ waitUntil: (promise) => { pending = promise; } });
  return pending;
}

for (const path of ['../public/sw.js', '../../BWellnessCoach-static-preview/sw.js']) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const current = source.match(/const CACHE_NAME = '([^']+)'/)[1];
  test(`${path}: failed precache rejects install without skipWaiting`, async () => {
    const worker = loadWorker(source, { fail: true });
    await assert.rejects(dispatch(worker.handlers.install), /precache failed/);
    assert.equal(worker.skipped(), 0);
  });
  test(`${path}: successful precache allows activation`, async () => {
    const worker = loadWorker(source);
    await dispatch(worker.handlers.install);
    assert.equal(worker.skipped(), 1);
    assert.ok(worker.requests.length > 0);
    assert.ok(worker.requests.every(request => request.cache === 'reload'));
    assert.ok(worker.requests.some(request => request.url === 'https://example.test/app/styles.css'));
  });
  test(`${path}: activation preserves unrelated and current caches`, async () => {
    const worker = loadWorker(source, { names: ['b-wellness-coach-old', current, 'other-app-cache'] });
    await dispatch(worker.handlers.activate);
    assert.deepEqual(worker.deleted, ['b-wellness-coach-old']);
  });
}
