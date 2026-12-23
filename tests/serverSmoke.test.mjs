import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveSafePath, requestHandler } from '../server.mjs';
import { run15TurnEvaluation } from '../eval/run-eval.mjs';

test('server smoke test: resolves valid static assets and blocks path traversal', () => {
  const validPaths = [
    '/',
    '/index.html',
    '/styles.css',
    '/app.mjs',
    '/capabilities.mjs',
    '/sw.js',
    '/manifest.json',
    '/stretchCanvas.mjs',
    '/src/core/coach.mjs',
    '/src/core/brief.mjs',
    '/src/core/mealCheckIn.mjs',
    '/src/core/stretch3d.mjs',
    '/src/core/wellnessModules.mjs',
    '/src/core/speech.mjs',
    '/src/core/firebaseAiLogicTts.mjs',
    '/src/core/privacy.mjs',
  ];

  for (const p of validPaths) {
    const resolved = resolveSafePath(p);
    assert.ok(resolved && fs.existsSync(resolved), `Expected ${p} to resolve to existing file`);
  }

  assert.equal(resolveSafePath('/../../README.md'), null);
  assert.equal(resolveSafePath('/src/core/../../server.mjs'), null);
});

test('server smoke test: requestHandler returns 200 for HEAD / and 404/405 appropriately', () => {
  const mockRes = () => {
    const out = { status: 0, headers: {}, body: '' };
    return {
      out,
      writeHead(code, headers) {
        out.status = code;
        out.headers = headers;
      },
      end(chunk = '') {
        out.body += chunk;
      },
    };
  };

  const r1 = mockRes();
  requestHandler({ method: 'HEAD', url: '/' }, r1);
  assert.equal(r1.out.status, 200);
  assert.match(r1.out.headers['Content-Type'], /text\/html/);

  const r2 = mockRes();
  requestHandler({ method: 'GET', url: '/../../README.md' }, r2);
  assert.equal(r2.out.status, 404);

  const r3 = mockRes();
  requestHandler({ method: 'POST', url: '/' }, r3);
  assert.equal(r3.out.status, 405);
});

test('15-turn evidence-based evaluation passes all 15 turns and reload persistence', async () => {
  const report = await run15TurnEvaluation();
  assert.equal(report.actualExecuted.failedTurns, 0);
  assert.equal(report.actualExecuted.passedTurns, 15);
  assert.equal(report.actualExecuted.persistenceAcrossReloadVerified, true);
});
