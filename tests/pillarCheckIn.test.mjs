import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, PILLARS, PROVENANCE } from '../src/core/memory.mjs';
import { PILLAR_PROMPTS, createPillarDraft, confirmPillarDraft, isPillarEntryPersisted } from '../src/core/pillarCheckIn.mjs';

function storage() {
  const data = new Map();
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
}

test('all prompts create unlogged drafts and reject empty or exact unknowns', () => {
  const store = new MemoryStore(storage());
  for (const p of PILLARS) {
    assert.ok(PILLAR_PROMPTS[p.id]);
    for (const note of ['', '  ', 'unknown', "I don't know", '?']) {
      assert.equal(createPillarDraft({ pillar: p.id, note }).valid, false);
    }
    const draft = createPillarDraft({ pillar: p.id, note: 'fictional note' });
    assert.equal(draft.valid, true);
    assert.equal(draft.status, 'pending-confirmation');
    assert.equal(draft.provenance, PROVENANCE.USER_ENTERED);
    assert.match(draft.unknowns, /not a measurement/);
  }
  assert.equal(store.state.entries.length, 0);
  assert.equal(createPillarDraft({ pillar: 'invalid', note: 'note' }).valid, false);
  assert.throws(() => confirmPillarDraft(null, store));
});

test('only confirmed notes persist locally without altering old records', () => {
  const backing = storage();
  const store = new MemoryStore(backing);
  const old = store.addEntry({ pillar: 'sleep', summary: 'old fictional record', value: 7, unit: 'hours', provenance: PROVENANCE.USER_ENTERED, isOnline: false });
  const oldCopy = JSON.parse(JSON.stringify(old));
  const cancelled = createPillarDraft({ pillar: 'focus', note: 'cancelled fictional note' });
  const edited = createPillarDraft({ pillar: 'focus', note: 'edited fictional note; some details unknown' });
  assert.equal(store.state.entries.length, 1);
  assert.notEqual(cancelled.summary, edited.summary);
  for (const p of PILLARS) {
    const draft = p.id === 'focus' ? edited : createPillarDraft({ pillar: p.id, note: 'fictional ' + p.id });
    const entry = confirmPillarDraft(draft, store);
    assert.equal(entry.summary, draft.summary);
    assert.equal(entry.value, null);
    assert.equal(entry.provenance, PROVENANCE.USER_ENTERED);
    assert.equal(entry.localOnly, true);
    assert.equal(entry.synced, false);
  }
  const reloaded = new MemoryStore(backing);
  assert.equal(reloaded.state.entries.length, PILLARS.length + 1);
  assert.deepEqual(reloaded.state.entries.find(e => e.id === old.id), oldCopy);
  assert.equal(reloaded.state.entries.some(e => e.summary === cancelled.summary), false);
  assert.equal(reloaded.state.entries.filter(e => e.localOnly).length, PILLARS.length);
});

test('read-back distinguishes stored entries from quota failure', () => {
  const good = new MemoryStore(storage());
  const draft = createPillarDraft({ pillar: 'screen', note: 'fictional screen note' });
  const saved = confirmPillarDraft(draft, good);
  assert.equal(isPillarEntryPersisted(saved, good), true);
  const broken = new MemoryStore({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  const memoryOnly = confirmPillarDraft(draft, broken);
  assert.equal(broken.state.entries.length, 1);
  assert.equal(isPillarEntryPersisted(memoryOnly, broken), false);
  assert.equal(isPillarEntryPersisted(memoryOnly, { storage: { getItem: () => '{bad' }, storageKey: 'x' }), false);
});
