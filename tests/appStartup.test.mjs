import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function createMockElement(id = '') {
  const listeners = new Map();
  const attrs = new Map();
  const classes = new Set();
  return {
    id,
    children: [],
    dataset: {},
    style: { setProperty() {} },
    textContent: '',
    innerHTML: '',
    value: 'en-IN',
    checked: false,
    disabled: false,
    hidden: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      has: (c) => classes.has(c),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    addEventListener: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    fire(ev) {
      for (const fn of listeners.get(ev) || []) {
        fn({ preventDefault() {} });
      }
    },
    click() {
      for (const fn of listeners.get('click') || []) {
        fn({ preventDefault() {} });
      }
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    focus() { this.focusCount = (this.focusCount || 0) + 1; },
    scrollIntoView() {},
  };
}

async function runAppStartup({ mode = 'static-preview', preloadedSettings = null, keepGlobals = false } = {}) {
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, createMockElement(id));
    return elements.get(id);
  };

  const storageMap = new Map();
  if (preloadedSettings) {
    storageMap.set('b_wellness_coach_v1', JSON.stringify({ settings: preloadedSettings }));
  }

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevNavigator = globalThis.navigator;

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
    getElementById: getEl,
    createElement: () => createMockElement('created'),
    querySelectorAll: () => [],
    querySelector: (sel) => {
      if (sel === 'meta[name="b-coach-mode"]') {
        return { getAttribute: () => mode };
      }
      return null;
    },
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: true },
    configurable: true,
  });

  const restore = () => {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    if (prevNavigator !== undefined) {
      Object.defineProperty(globalThis, 'navigator', {
        value: prevNavigator,
        configurable: true,
      });
    }
  };

  try {
    const suffix = `?startup=${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const modPath =
      mode === 'static-preview'
        ? `../../BWellnessCoach-static-preview/app.mjs${suffix}`
        : `../public/app.mjs${suffix}`;
    await import(modPath);
    await new Promise((r) => setTimeout(r, 15)); // let async renderCapabilities() settle
    return { elements, storageMap, restore };
  } finally {
    if (!keepGlobals) restore();
  }
}

test('startup regression: static preview initializes cleanly with default settings', async () => {
  const { elements } = await runAppStartup({ mode: 'static-preview' });

  const hudBrief = elements.get('hud-brief');
  assert.ok(hudBrief.textContent.includes('0/6 pillars have local entries'));
  assert.equal(elements.get('chat-thread').children.length, 1);
  assert.equal(elements.get('btn-orb').dataset.state, 'needs-consent');
  assert.equal(elements.get('mic-consent-toggle').checked, false);
  assert.equal(elements.get('btn-mic').disabled, true);
  assert.equal(elements.get('cloud-voice-consent-toggle').disabled, true);
  assert.equal(elements.get('btn-gemini-demo-tts').disabled, true);
});

test('startup regression: static preview makes zero /api/* backend probes (no /api/sarvam/status 404)', async () => {
  const prevFetch = globalThis.fetch;
  const calledUrls = [];
  globalThis.fetch = async (url) => {
    calledUrls.push(String(url));
    return { ok: false, status: 404, async json() { return {}; } };
  };
  try {
    const { elements } = await runAppStartup({ mode: 'static-preview' });
    assert.deepEqual(calledUrls, [], `Unexpected fetch calls in static preview: ${calledUrls.join(', ')}`);
    assert.match(elements.get('sarvam-status').textContent, /Unavailable in static preview/i);
    assert.equal(elements.get('sarvam-consent-toggle').disabled, true);
  } finally {
    globalThis.fetch = prevFetch;
  }

  for (const appPath of ['BWellnessCoach/public/app.mjs', 'BWellnessCoach-static-preview/app.mjs']) {
    const src = fs.readFileSync(appPath, 'utf8');
    const probes = src.match(/fetch\('\/api\/sarvam\/status'\)/g) || [];
    assert.equal(probes.length, 1, `Expected exactly 1 guarded /api/sarvam/status probe in ${appPath}`);
  }
});

test('startup regression: muted-voice path (voiceOutputEnabled=false) initializes without ReferenceError', async () => {
  const { elements } = await runAppStartup({
    mode: 'static-preview',
    preloadedSettings: { cloudConsent: false, voiceOutputEnabled: false },
  });

  assert.ok(elements.get('hud-brief').textContent.includes('0/6 pillars have local entries'));
  assert.equal(elements.get('btn-tts-toggle').getAttribute('aria-pressed'), 'false');
  assert.equal(elements.get('btn-orb').dataset.state, 'needs-consent');
  assert.match(elements.get('voice-chip').textContent, /muted/i);
});

test('CSS & HTML regression: [hidden] overrides .eye-break display:flex so idle/cancelled panel stays hidden', () => {
  for (const dir of [new URL('../public/', import.meta.url), new URL('../../BWellnessCoach-static-preview/', import.meta.url)]) {
    const html = fs.readFileSync(new URL('index.html', dir), 'utf8');
    const css = fs.readFileSync(new URL('styles.css', dir), 'utf8');
    assert.match(html, /<div id="eye-break" class="eye-break" hidden>/);
    assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  }
});

test('eye-break lifecycle regression: start, cancel without logging & reset stale 19, and completion', async () => {
  const prevSetInterval = globalThis.setInterval;
  const prevClearInterval = globalThis.clearInterval;
  let intervalFn = null;
  let nextId = 1;
  let activeId = null;

  globalThis.setInterval = (fn) => {
    intervalFn = fn;
    activeId = nextId++;
    return activeId;
  };
  globalThis.clearInterval = (id) => {
    if (id === activeId) {
      intervalFn = null;
      activeId = null;
    }
  };

  let restoreGlobals = () => {};
  try {
    const { elements, storageMap, restore } = await runAppStartup({
      mode: 'static-preview',
      preloadedSettings: { cloudConsent: false, voiceOutputEnabled: false },
      keepGlobals: true,
    });
    restoreGlobals = restore;

    // Simulate initial HTML `hidden` attribute on #eye-break
    const eyeBreak = elements.get('eye-break');
    eyeBreak.hidden = true;

    const btnAction = elements.get('btn-hud-action');
    const btnCancel = elements.get('btn-eye-break-cancel');
    const countEl = elements.get('eye-break-count');

    // 1. Start eye break
    btnAction.click();
    assert.equal(eyeBreak.hidden, false);
    assert.equal(btnAction.disabled, true);
    assert.equal(countEl.textContent, '20');
    assert.ok(intervalFn);

    // 2. Tick once to 19, then cancel -> must hide, reset count to 20, and log NOTHING
    intervalFn();
    assert.equal(countEl.textContent, '19');

    btnCancel.click();
    assert.equal(eyeBreak.hidden, true);
    assert.equal(countEl.textContent, '20');
    assert.equal(btnAction.disabled, false);
    assert.equal(intervalFn, null);
    assert.match(elements.get('voice-status').textContent, /cancelled — nothing logged/i);

    const savedAfterCancel = JSON.parse(storageMap.get('b_wellness_coach_v1'));
    assert.equal((savedAfterCancel.entries || []).length, 0);

    // 3. Start again and complete all 20 ticks -> hides, resets to 20, logs app-timer entry
    btnAction.click();
    assert.equal(eyeBreak.hidden, false);
    for (let i = 0; i < 20; i += 1) {
      intervalFn();
    }
    assert.equal(eyeBreak.hidden, true);
    assert.equal(countEl.textContent, '20');
    assert.equal(btnAction.disabled, false);
    assert.equal(intervalFn, null);

    const savedAfterComplete = JSON.parse(storageMap.get('b_wellness_coach_v1'));
    assert.equal(savedAfterComplete.entries.length, 1);
    assert.equal(savedAfterComplete.entries[0].pillar, 'environment');
    assert.equal(savedAfterComplete.entries[0].provenance, 'app-timer');
  } finally {
    restoreGlobals();
    globalThis.setInterval = prevSetInterval;
    globalThis.clearInterval = prevClearInterval;
  }
});
test('meal review invalidates when inputs change', async () => {
  for (const mode of ['static-preview']) {
    const { elements, storageMap, restore } = await runAppStartup({ mode, keepGlobals: true });
    try {
      const form = elements.get('meal-form');
      const items = elements.get('meal-items-input');
      const portion = elements.get('meal-portion-select');
      const box = elements.get('meal-draft-box');
      const summary = elements.get('meal-draft-summary');
      const count = () => (JSON.parse(storageMap.get('b_wellness_coach_v1') || '{}').entries || []).length;
      elements.get('meal-label-select').value = 'lunch';
      portion.value = 'unspecified';
      items.value = 'rice';
      form.fire('submit');
      assert.equal(box.hidden, false);
      assert.match(summary.textContent, /rice/);
      items.value = 'beans';
      form.fire('input');
      assert.equal(box.hidden, true);
      assert.equal(summary.textContent, '');
      elements.get('btn-meal-confirm').click();
      assert.equal(count(), 0);
      form.fire('submit');
      assert.match(summary.textContent, /beans/);
      portion.value = 'moderate';
      form.fire('change');
      assert.equal(box.hidden, true);
      elements.get('btn-meal-confirm').click();
      assert.equal(count(), 0);
      form.fire('submit');
      assert.match(summary.textContent, /beans/);
      assert.match(summary.textContent, /moderate/);
      elements.get('btn-meal-confirm').click();
      assert.equal(count(), 1);
    } finally {
      restore();
    }
  }
});


test('pillar check-in review, edit, cancel and confirm remain local', async () => {
  const { elements, storageMap, restore } = await runAppStartup({ mode: 'static-preview', keepGlobals: true });
  try {
    const form = elements.get('pillar-check-form');
    const select = elements.get('pillar-check-select');
    const note = elements.get('pillar-check-note');
    const box = elements.get('pillar-check-draft');
    const entries = () => JSON.parse(storageMap.get('b_wellness_coach_v1') || '{}').entries || [];
    select.value = 'sleep'; select.fire('change');
    note.value = 'unknown'; form.fire('submit');
    assert.equal(box.hidden, true); assert.equal(entries().length, 0);
    note.value = 'fictional sleep routine'; note.fire('input'); form.fire('submit');
    assert.equal(box.hidden, false); assert.match(elements.get('pillar-check-summary').textContent, /fictional sleep routine/);
    elements.get('pillar-check-edit').click();
    assert.equal(box.hidden, true); assert.equal(entries().length, 0);
    note.value = 'edited fictional note'; note.fire('input'); form.fire('submit');
    elements.get('pillar-check-cancel').click();
    assert.equal(box.hidden, true); assert.equal(entries().length, 0);
    select.value = 'sleep'; select.fire('change');
    note.value = 'fictional note'; form.fire('submit');
    note.value = 'changed fictional note'; note.fire('input');
    assert.equal(box.hidden, true);
    elements.get('pillar-check-confirm').click();
    assert.equal(entries().length, 0);
    form.fire('submit'); elements.get('pillar-check-confirm').click();
    elements.get('pillar-check-confirm').click();
    assert.equal(entries().length, 1);
    assert.equal(entries()[0].summary, 'changed fictional note');
    assert.equal(entries()[0].value, null);
    assert.equal(entries()[0].provenance, 'user-entered');
    assert.equal(entries()[0].localOnly, true);
  } finally { restore(); }
});

test('review feedback identifies unsaved drafts in static preview', async () => {
  for (const mode of ['static-preview']) {
    const { elements, storageMap, restore } = await runAppStartup({ mode, keepGlobals: true });
    try {
      const count = () => (JSON.parse(storageMap.get('b_wellness_coach_v1') || '{}').entries || []).length;
      const select = elements.get('pillar-check-select');
      const note = elements.get('pillar-check-note');
      select.value = 'sleep'; select.fire('change');
      note.value = 'fictional sleep routine';
      elements.get('pillar-check-form').fire('submit');
      assert.equal(elements.get('pillar-check-draft').hidden, false);
      assert.equal(elements.get('pillar-check-feedback').textContent, 'Review ready below; not saved yet.');
      assert.equal(count(), 0);
      elements.get('meal-label-select').value = 'lunch';
      elements.get('meal-portion-select').value = 'unspecified';
      elements.get('meal-items-input').value = 'rice, unknown';
      elements.get('meal-form').fire('submit');
      assert.equal(elements.get('meal-draft-box').hidden, false);
      assert.equal(elements.get('meal-feedback').textContent, 'Review ready below; not saved yet.');
      assert.equal(count(), 0);
    } finally {
      restore();
    }
  }
});

test('review controls retain a focus target after a draft closes', async () => {
  for (const dir of [new URL('../public/', import.meta.url), new URL('../../BWellnessCoach-static-preview/', import.meta.url)]) {
    const html = fs.readFileSync(new URL('index.html', dir), 'utf8');
    assert.match(html, /id="pillar-check-review"/);
    assert.match(html, /id="btn-meal-review"/);
    assert.match(html, /id="pillar-check-feedback"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(html, /id="meal-feedback"[^>]*role="status"[^>]*aria-live="polite"/);
  }
  const { elements, restore } = await runAppStartup({ mode: 'static-preview', keepGlobals: true });
  try {
    elements.get('pillar-check-select').value = 'sleep';
    elements.get('pillar-check-note').value = 'fictional note';
    elements.get('pillar-check-form').fire('submit');
    elements.get('pillar-check-confirm').click();
    assert.equal(elements.get('pillar-check-review').focusCount, 1);
    elements.get('meal-label-select').value = 'lunch';
    elements.get('meal-portion-select').value = 'unspecified';
    elements.get('meal-items-input').value = 'rice';
    elements.get('meal-form').fire('submit');
    elements.get('btn-meal-cancel').click();
    assert.equal(elements.get('btn-meal-review').focusCount, 1);
    elements.get('meal-items-input').value = 'rice';
    elements.get('meal-form').fire('submit');
    elements.get('btn-meal-confirm').click();
    assert.equal(elements.get('btn-meal-review').focusCount, 2);
  } finally {
    restore();
  }
});

test('reset requires confirmation and discards pending drafts only when approved', async () => {
  const { elements, storageMap, restore } = await runAppStartup({ mode: 'static-preview', keepGlobals: true });
  try {
    elements.get('btn-demo-data').click();
    const before = storageMap.get('b_wellness_coach_v1');
    assert.ok(JSON.parse(before).entries.length > 0);
    elements.get('pillar-check-select').value = 'sleep';
    elements.get('pillar-check-note').value = 'fictional sleep note';
    elements.get('pillar-check-form').fire('submit');
    elements.get('meal-label-select').value = 'lunch';
    elements.get('meal-portion-select').value = 'unspecified';
    elements.get('meal-items-input').value = 'rice';
    elements.get('meal-form').fire('submit');
    elements.get('chat-input').value = 'unsent fictional chat';
    elements.get('camera-text-input').value = 'unsent fictional camera text';
    let prompt = '';
    window.confirm = message => { prompt = message; return false; };
    elements.get('btn-clear-data').click();
    assert.match(prompt, /cannot be undone/i);
    assert.match(prompt, /Stop the mic and finish any active turn/);
    assert.equal(storageMap.get('b_wellness_coach_v1'), before);
    assert.equal(elements.get('pillar-check-draft').hidden, false);
    assert.equal(elements.get('meal-draft-box').hidden, false);
    delete window.confirm;
    elements.get('btn-clear-data').click();
    assert.equal(storageMap.get('b_wellness_coach_v1'), before);
    window.confirm = () => true;
    elements.get('btn-clear-data').click();
    assert.equal(JSON.parse(storageMap.get('b_wellness_coach_v1')).entries.length, 0);
    assert.equal(elements.get('pillar-check-draft').hidden, true);
    assert.equal(elements.get('meal-draft-box').hidden, true);
    assert.equal(elements.get('pillar-check-note').value, '');
    assert.equal(elements.get('meal-items-input').value, '');
    assert.equal(elements.get('chat-input').value, '');
    assert.equal(elements.get('camera-text-input').value, '');
    elements.get('pillar-check-confirm').click();
    elements.get('btn-meal-confirm').click();
    assert.equal(JSON.parse(storageMap.get('b_wellness_coach_v1')).entries.length, 0);
  } finally {
    restore();
  }
});

test('reset warns when storage writes cannot be verified', async () => {
  const { elements, storageMap, restore } = await runAppStartup({ mode: 'static-preview', keepGlobals: true });
  try {
    elements.get('btn-demo-data').click();
    const before = storageMap.get('b_wellness_coach_v1');
    window.confirm = () => true;
    window.localStorage.setItem = () => { throw new Error('storage unavailable'); };
    elements.get('btn-clear-data').click();
    assert.equal(storageMap.get('b_wellness_coach_v1'), before);
    assert.match(elements.get('voice-status').textContent, /could not be verified/);
  } finally {
    restore();
  }
});

test('playback status clears on finish and preserves newer messages', async () => {
  const prevAudio = globalThis.Audio;
  let audio;
  globalThis.Audio = class {
    constructor() { audio = this; }
    play() { return Promise.resolve(); }
    pause() {}
  };
  let restore = () => {};
  try {
    const app = await runAppStartup({ mode: 'static-preview', keepGlobals: true });
    restore = app.restore;
    const { elements } = app;
    const status = elements.get('voice-status');
    elements.get('btn-play-fola').click();
    await Promise.resolve();
    assert.match(status.textContent, /^Playing:/);
    audio.onended();
    assert.doesNotMatch(status.textContent, /^Playing:/);
    elements.get('btn-play-fola').click();
    await Promise.resolve();
    status.textContent = 'A newer message';
    audio.onended();
    assert.equal(status.textContent, 'A newer message');
  } finally {
    restore();
    if (prevAudio === undefined) delete globalThis.Audio;
    else globalThis.Audio = prevAudio;
  }
});
