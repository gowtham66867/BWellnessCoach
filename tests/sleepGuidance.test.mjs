import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('sleep guidance is consistent and bounded in both builds', async () => {
  const roots = [new URL('../public/', import.meta.url), new URL('../../BWellnessCoach-static-preview/', import.meta.url)];
  const fragments = [];
  for (const root of roots) {
    const html = await readFile(new URL('index.html', root), 'utf8');
    const start = html.indexOf('<details class="meal-reflection sleep-guidance">');
    assert.notEqual(start, -1);
    const end = html.indexOf('</details>', start);
    assert.ok(end > start);
    const fragment = html.slice(start, end + '</details>'.length);
    fragments.push(fragment);
    assert.ok(fragment.includes('does not measure sleep stages or read wearable data'));
    assert.ok(fragment.includes('Core, REM and deep sleep are unknown here'));
    assert.ok(fragment.includes('General ideas, not based on your data'));
    assert.ok(fragment.includes('https://www.nhlbi.nih.gov/health/sleep-deprivation/healthy-sleep-habits'));
    assert.ok(fragment.includes('target="_blank" rel="noopener noreferrer"'));
  }
  assert.equal(fragments[0], fragments[1]);
});

