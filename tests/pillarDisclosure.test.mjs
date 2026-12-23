import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('pillar form discloses browser storage without automatic redaction', () => {
  for (const path of ['../public/index.html', '../../BWellnessCoach-static-preview/index.html']) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    const start = html.indexOf('id="pillar-check-heading"');
    const end = html.indexOf('id="pillar-check-form"', start);
    assert.ok(start >= 0 && end > start, `missing pillar form in ${path}`);
    assert.match(html.slice(start, end), /class="checkin-disclosure"/);
    assert.match(html.slice(start, end), /Confirmed notes use browser storage without automatic redaction\./);
  }
});
