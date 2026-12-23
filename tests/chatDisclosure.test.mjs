import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('chat explains storage and limited redaction before input in both builds', () => {
  for (const path of ['../public/index.html', '../../BWellnessCoach-static-preview/index.html']) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    const notice = html.indexOf('id="chat-disclosure"');
    const input = html.indexOf('id="chat-input"');
    assert.ok(notice >= 0 && input > notice, `missing disclosure before input in ${path}`);
    assert.match(html.slice(notice, input), /messages may be saved automatically in browser storage/);
    assert.match(html.slice(notice, input), /Best-effort redaction can miss details/);
    assert.match(html.slice(input, input + 140), /aria-describedby="chat-disclosure"/);
  }
});
