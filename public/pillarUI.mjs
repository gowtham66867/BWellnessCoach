import { PILLARS } from './src/core/memory.mjs';
import { PILLAR_PROMPTS, createPillarDraft, confirmPillarDraft, isPillarEntryPersisted } from './src/core/pillarCheckIn.mjs';

export function setupPillarCheckIn(memory, renderAll) {
  const get = id => document.getElementById(id);
  const form = get('pillar-check-form'), select = get('pillar-check-select');
  const note = get('pillar-check-note'), prompt = get('pillar-check-prompt');
  const feedback = get('pillar-check-feedback'), box = get('pillar-check-draft');
  let pending = null;
  const invalidate = () => {
    if (!pending) return;
    pending = null; box.hidden = true;
    feedback.textContent = 'Changed. Review again before saving.';
  };
  select.addEventListener('change', () => {
    invalidate();
    prompt.textContent = PILLAR_PROMPTS[select.value] || 'Choose a pillar to see a prompt.';
  });
  note.addEventListener('input', invalidate);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const draft = createPillarDraft({ pillar: select.value, note: note.value });
    if (!draft.valid) { pending = null; box.hidden = true; feedback.textContent = draft.prompt; return; }
    pending = draft; feedback.textContent = 'Review ready below; not saved yet.';
    const label = PILLARS.find(p => p.id === draft.pillar).label;
    get('pillar-check-summary').textContent = label + ': ' + draft.summary + ' (user-entered)';
    get('pillar-check-unknowns').textContent = draft.unknowns;
    get('pillar-check-next').textContent = draft.nextStep;
    box.hidden = false;
  });
  get('pillar-check-edit').addEventListener('click', () => {
    pending = null; box.hidden = true;
    feedback.textContent = 'Edit the note, then review again.'; note.focus();
  });
  get('pillar-check-cancel').addEventListener('click', () => {
    pending = null; box.hidden = true; select.value = ''; note.value = '';
    prompt.textContent = 'Choose a pillar to see a prompt.';
    feedback.textContent = 'Check-in cancelled; nothing logged.';
  });
  get('pillar-check-confirm').addEventListener('click', () => {
    if (!pending) return;
    let entry;
    try {
      entry = confirmPillarDraft(pending, memory);
    } catch {
      feedback.textContent = 'Could not add this note. Review and try again.';
      return;
    }
    const persisted = isPillarEntryPersisted(entry, memory);
    pending = null; box.hidden = true; select.value = ''; note.value = '';
    prompt.textContent = 'Choose a pillar to see a prompt.';
    feedback.textContent = persisted
      ? 'Saved locally as a user-entered note.'
      : 'Note is in memory for this session; local storage could not be verified and it may be lost on reload.';
    renderAll();
    get('pillar-check-review').focus();
  });
  return () => {
    pending = null; box.hidden = true; select.value = ''; note.value = '';
    prompt.textContent = 'Choose a pillar to see a prompt.'; feedback.textContent = '';
    for (const id of ['pillar-check-summary', 'pillar-check-unknowns', 'pillar-check-next']) get(id).textContent = '';
  };
}
