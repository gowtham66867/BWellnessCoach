import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMealDraft } from '../src/core/mealCheckIn.mjs';
import { MemoryStore, PROVENANCE } from '../src/core/memory.mjs';
import { CostLog } from '../src/core/costLog.mjs';
import { BWellnessCoach } from '../src/core/coach.mjs';

test('createMealDraft asks rather than guesses on empty or unknown food inputs', () => {
  for (const input of ['', '   ', 'unknown', 'not sure', 'pata nahi', '???']) {
    const res = createMealDraft({ itemsText: input, mealLabel: 'lunch', portion: 'moderate' });
    assert.equal(res.valid, false);
    assert.equal(res.status, 'needs-input');
    assert.equal(res.reason, 'empty_or_unknown_food');
    assert.match(res.prompt, /not guess|अनुमान नहीं|guess nahi/i);
  }
});

test('createMealDraft never estimates nutrients/calories or assumes allergies/conditions', () => {
  const draft = createMealDraft({
    itemsText: '2 rotis, dal, cucumber',
    mealLabel: 'lunch',
    portion: 'unspecified',
    lang: 'en',
  });

  assert.equal(draft.valid, true);
  assert.equal(draft.status, 'pending-confirmation');
  assert.deepEqual(draft.foods, ['2 rotis', 'dal', 'cucumber']);
  assert.equal(draft.portion, 'unspecified');
  assert.equal(draft.provenance, PROVENANCE.USER_ENTERED);
  assert.ok(draft.unknowns.some((u) => /nutrient quantities.*unknown/i.test(u)));
  assert.ok(draft.unknowns.some((u) => /Allergies.*not assumed/i.test(u)));
  assert.match(draft.nextStep, /No calories\/macros estimated/i);
});

test('meal check-in confirmMealCheckIn logs under food with user-entered provenance and $0.00 cost', () => {
  const memoryStore = new MemoryStore();
  const costLog = new CostLog();
  const coach = new BWellnessCoach({ memoryStore, costLog });

  const draft = createMealDraft({
    itemsText: 'poha, chai',
    mealLabel: 'breakfast',
    portion: 'light',
    lang: 'hinglish',
  });
  assert.equal(draft.valid, true);
  // Before confirm, nothing is logged
  assert.equal(memoryStore.state.entries.length, 0);

  const res = coach.confirmMealCheckIn(draft, { isOnline: false });
  assert.equal(res.route, 'on-device');
  assert.equal(res.provenance, PROVENANCE.USER_ENTERED);
  assert.equal(res.entry.pillar, 'food');
  assert.equal(res.logEntry.estimatedCostUsd, 0);
  assert.match(res.entry.summary, /breakfast: poha, chai \(portion: light\)/);
  assert.doesNotMatch(res.reply, /will sync/i);
});

test('meal check-in mobile visibility & edit/cancel regression: draft starts hidden and cancel logs nothing', async () => {
  for (const dir of [new URL('../public/', import.meta.url), new URL('../../BWellnessCoach-static-preview/', import.meta.url)]) {
    const html = fs.readFileSync(new URL('index.html', dir), 'utf8');
    const css = fs.readFileSync(new URL('styles.css', dir), 'utf8');
    assert.match(html, /<div id="meal-draft-box" class="meal-draft" hidden>/);
    assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  }

  // Exercise UI wiring in app.mjs: review -> edit -> review -> cancel -> confirm
  const elements = new Map();
  const makeEl = (id = '') => {
    const listeners = new Map();
    const attrs = new Map();
    return {
      id,
      children: [],
      dataset: {},
      style: { setProperty() {} },
      textContent: '',
      innerHTML: '',
      value: id === 'meal-label-select' ? 'lunch' : id === 'meal-portion-select' ? 'unspecified' : 'en-IN',
      checked: false,
      disabled: false,
      hidden: id === 'meal-draft-box' || id === 'eye-break',
      classList: { add() {}, remove() {}, has: () => false, toggle() {} },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev) {
        for (const fn of listeners.get(ev) || []) fn({ preventDefault() {} });
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      focus() {},
      scrollIntoView() {},
    };
  };

  const storageMap = new Map();
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevNav = globalThis.navigator;

  globalThis.window = {
    isSecureContext: true,
    location: { origin: 'http://127.0.0.1:8444' },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
    addEventListener() {},
  };
  globalThis.document = {
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement: () => makeEl('created'),
    querySelectorAll: () => [],
    querySelector: (sel) => (sel === 'meta[name="b-coach-mode"]' ? { getAttribute: () => 'static-preview' } : null),
  };
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

  try {
    await import(`../../BWellnessCoach-static-preview/app.mjs?meal=${Date.now()}`);
    await new Promise((r) => setTimeout(r, 15));

    const mealForm = elements.get('meal-form');
    const itemsInput = elements.get('meal-items-input');
    const portionSelect = elements.get('meal-portion-select');
    const draftBox = elements.get('meal-draft-box');
    const btnEdit = elements.get('btn-meal-edit');
    const btnCancel = elements.get('btn-meal-cancel');
    const btnConfirm = elements.get('btn-meal-confirm');

    // 1. Empty input -> stays hidden, asks user
    itemsInput.value = '';
    mealForm.dispatch('submit');
    assert.equal(draftBox.hidden, true);
    assert.match(elements.get('meal-feedback').textContent, /What did you eat/i);

    // 2. Valid input -> shows draft, Edit hides draft without logging
    itemsInput.value = 'idli, sambar';
    portionSelect.value = 'moderate';
    mealForm.dispatch('submit');
    assert.equal(draftBox.hidden, false);

    btnEdit.dispatch('click');
    assert.equal(draftBox.hidden, true);
    assert.equal(storageMap.get('b_wellness_coach_v1'), undefined);

    // 3. Review again then Cancel -> hides draft, clears input, logs nothing
    itemsInput.value = 'idli, sambar, chutney';
    mealForm.dispatch('submit');
    assert.equal(draftBox.hidden, false);

    btnCancel.dispatch('click');
    assert.equal(draftBox.hidden, true);
    assert.equal(itemsInput.value, '');
    assert.equal(storageMap.get('b_wellness_coach_v1'), undefined);

    // 4. Review and Confirm -> logs 1 food entry with user-entered provenance
    itemsInput.value = 'dal, rice';
    portionSelect.value = 'heavy';
    mealForm.dispatch('submit');
    assert.equal(draftBox.hidden, false);

    btnConfirm.dispatch('click');
    assert.equal(draftBox.hidden, true);
    const saved = JSON.parse(storageMap.get('b_wellness_coach_v1'));
    assert.equal(saved.entries.length, 1);
    assert.equal(saved.entries[0].pillar, 'food');
    assert.equal(saved.entries[0].provenance, 'user-entered');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    if (prevNav !== undefined) {
      Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    }
  }
});
