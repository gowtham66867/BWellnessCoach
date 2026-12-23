import { PILLARS, PROVENANCE } from './memory.mjs';

// These prompts gather voluntary notes, not sensor readings.
export const PILLAR_PROMPTS = Object.freeze({
  focus: 'What would you like to note about focus or a pause today?',
  food: 'What would you like to note about food today? For foods and portions, use Meal Check-In.',
  exercise: 'What movement or rest would you like to note today?',
  health: 'What health-related note would you like to remember? Sharing details is optional.',
  sleep: 'What would you like to note about your rest or sleep routine?',
  screen: 'What would you like to note about screen use or an eye break?',
  stress: 'What, if anything, would you like to note about stress or a pause?',
  belonging: 'What connection goal or reflection would you like to note?',
  environment: 'What have you noticed about your surroundings?',
});
const UNKNOWN = /^(?:unknown|not sure|unsure|i do not know|i don't know|don't know|na|n\/a|\?)[.!?]*$/i;

export function createPillarDraft({ pillar, note } = {}) {
  if (!PILLARS.some(p => p.id === pillar)) return { valid: false, prompt: 'Choose a pillar.' };
  const summary = typeof note === 'string' ? note.trim() : '';
  if (!summary || UNKNOWN.test(summary)) return { valid: false, prompt: 'Add a detail you know, or cancel. Nothing has been logged.' };
  if (summary.length > 500) return { valid: false, prompt: 'Keep the note to 500 characters or fewer.' };
  return Object.freeze({
    valid: true, status: 'pending-confirmation', pillar, summary,
    provenance: PROVENANCE.USER_ENTERED,
    unknowns: 'This is your note, not a measurement. Unmentioned details and signals remain unknown.',
    nextStep: 'Optional: revisit this note later if useful.'
  });
}

export function confirmPillarDraft(draft, memoryStore) {
  if (!draft || draft.status !== 'pending-confirmation') throw new Error('No reviewed check-in to confirm.');
  const checked = createPillarDraft({ pillar: draft.pillar, note: draft.summary });
  if (!checked.valid) throw new Error('Invalid check-in.');
  return memoryStore.addEntry({
    pillar: checked.pillar, summary: checked.summary, value: null, unit: 'note',
    provenance: PROVENANCE.USER_ENTERED, isOnline: false, localOnly: true
  });
}

// A storage adapter can silently reject writes; do not claim durable local storage without a read-back.
export function isPillarEntryPersisted(entry, memoryStore) {
  try {
    const raw = memoryStore.storage?.getItem(memoryStore.storageKey);
    const saved = raw ? JSON.parse(raw) : null;
    return Boolean(saved?.entries?.some(e => e.id === entry.id && e.pillar === entry.pillar && e.summary === entry.summary && e.localOnly === true));
  } catch {
    return false;
  }
}
