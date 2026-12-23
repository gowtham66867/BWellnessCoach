import test from 'node:test';
import assert from 'node:assert/strict';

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
    value: '',
    checked: false,
    disabled: false,
    hidden: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)),
      has: (c) => classes.has(c),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    fire(ev) {
      for (const fn of listeners.get(ev) || []) {
        fn({ preventDefault() {} });
      }
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    focus() {},
    scrollIntoView() {},
  };
}

test('regression: saving a fictional Community note immediately refreshes habit strength without reload (and ignores whitespace)', async () => {
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, createMockElement(id));
    return elements.get(id);
  };
  const storageMap = new Map();

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevNavigator = globalThis.navigator;
  const prevFetch = globalThis.fetch;

  globalThis.fetch = async () => ({ ok: false, status: 404, async json() { return {}; } });
  globalThis.window = {
    isSecureContext: true,
    location: { origin: 'http://127.0.0.1:8765', hostname: '127.0.0.1' },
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
    querySelector: (sel) =>
      sel === 'meta[name="b-coach-mode"]' ? { getAttribute: () => 'static-preview' } : null,
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: true },
    configurable: true,
  });

  try {
    const suffix = `?v44=${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await import(`../../BWellnessCoach-static-preview/app.mjs${suffix}`);
    await new Promise((r) => setTimeout(r, 20));

    const strengthEl = elements.get('belonging-strength-val');
    const communityInput = elements.get('community-input');
    const communityList = elements.get('community-list');
    const communityForm = elements.get('community-form');

    // Initial isolated state: 0% / 0 active days
    assert.equal(strengthEl.textContent, '0% connection strength · 0 active days (14d)');

    // Whitespace-only submit is ignored and keeps 0%
    communityInput.value = '   ';
    communityForm.fire('submit');
    assert.equal(strengthEl.textContent, '0% connection strength · 0 active days (14d)');

    // Fictional note submit updates BOTH note list AND habit strength immediately (no reload)
    communityInput.value = 'Fictional test: a walk with a friend';
    communityForm.fire('submit');

    assert.equal(communityInput.value, '');
    assert.match(communityList.innerHTML, /Fictional test: a walk with a friend/);
    assert.equal(strengthEl.textContent, '15% connection strength · 1 active day (14d)');
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    if (prevNavigator !== undefined) {
      Object.defineProperty(globalThis, 'navigator', {
        value: prevNavigator,
        configurable: true,
      });
    }
  }
});
