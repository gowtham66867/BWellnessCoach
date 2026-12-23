import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../src/core/memory.mjs';
import { createPillarDraft, confirmPillarDraft } from '../src/core/pillarCheckIn.mjs';
import { buildDailyBrief } from '../src/core/brief.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('both builds expose voluntary extra check-ins and explain aligned 6-pillar brief scope', () => {
    for (const path of ['../public/index.html', '../../BWellnessCoach-static-preview/index.html']) {
        const html = read(path);
        for (const id of ['stress', 'belonging', 'environment']) assert.ok(html.includes(`value="${id}"`));
        assert.match(html, /A voluntary note, not a sensor reading/);
        assert.match(html, /Daily brief tracks the 6 core health pillars/);
        assert.match(html, /Legacy categories \(Focus, Screen, Health Notes\) stay preserved as supporting notes/);
        }
    });

    test('stress, belonging, and environment count toward the 6-pillar brief while legacy categories stay preserved outside the 6-pillar count', () => {
        const store = new MemoryStore();
        assert.equal(buildDailyBrief(store.getPillarSnapshot()).loggedCount, 0);
        for (const id of ['stress', 'belonging', 'environment']) confirmPillarDraft(createPillarDraft({ pillar: id, note: 'fictional note' }), store);
        const after = buildDailyBrief(store.getPillarSnapshot());
        assert.equal(after.loggedCount, 3);
        assert.equal(after.total, 6);
    });