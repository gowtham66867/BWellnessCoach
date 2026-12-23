import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('optional meal reflection is consistent and bounded in both builds', async () => {
  const roots = [new URL('../public/', import.meta.url), new URL('../../BWellnessCoach-static-preview/', import.meta.url)];
  const fragments = [];
  for (const root of roots) {
    const html = await readFile(new URL('index.html', root), 'utf8');
    const css = await readFile(new URL('styles.css', root), 'utf8');
    const match = html.match(/<details class="meal-reflection">([\s\S]*?)<\/details>/);
    assert.ok(match);
    const fragment = match[0];
    fragments.push(fragment);
    assert.match(fragment, /does not analyze your entry or estimate nutrients/);
    assert.match(fragment, /general idea, not personalized advice/);
    assert.match(fragment, /Guidance links open online/);
    assert.match(fragment, /https:\/\/www\.who\.int\/news-room\/fact-sheets\/detail\/healthy-diet/);
    assert.match(fragment, /https:\/\/nin\.res\.in\/dietaryguidelines\/pdfjs\/locale\/DGI_2024\.pdf/);
    assert.equal((fragment.match(/target="_blank" rel="noopener noreferrer"/g) || []).length, 2);
    assert.match(css, /\.meal-reflection a \{[^}]*min-height: 44px/);
  }
  assert.equal(fragments[0], fragments[1]);
});
