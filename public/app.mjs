// Shared by BWellnessCoach/public and BWellnessCoach-static-preview (byte-identical).
// Relative imports resolve correctly under both the local Node server and static hosting.
import { MemoryStore, PILLARS, PROVENANCE } from './src/core/memory.mjs';
import { CostLog } from './src/core/costLog.mjs';
import { detectUrgentHelp } from './src/core/urgentHelp.mjs';
import { BWellnessCoach } from './src/core/coach.mjs';
import { WellnessAgent } from './src/core/agent.mjs';
import { VoicePack } from './src/core/voicePack.mjs';
import { readTextInPhoto, OCR_FILES } from './src/core/posterReader.mjs';
import { eyeTestStatus, eyeTestReply, parseEyeTestDate, STORE_LOCATOR_URL } from './src/core/eyeTest.mjs';
import { SpeechController, MicRecognitionController, selectLocalTtsVoice, formatForSpeech } from './src/core/speech.mjs';
import { createFirebaseAiLogicTtsClient, FREE_TIER_DEMO_PHRASES, FREE_TIER_TEXT_PROMPTS } from './src/core/firebaseAiLogicTts.mjs';
import { speechLocaleFor } from './src/core/language.mjs';
import {
  BLINK, TRIAL_DAYS, blinkSeconds, createSampleTrial, createTrial, dayKey, familyDue, familyLine, familyReply,
  optometristSummary, resultReply, saveBlinkSession, saveFamilyTest, saveScore, trialResult, trialStatus,
} from './src/core/eyeDetective.mjs';
import { EYE_BREAK_SECONDS, NEXT_ACTION_PRIORITY } from './src/core/brief.mjs';
import {
  SIX_PILLAR_RITUALS,
  recommendGlassesRitual,
  getRitualById,
  getRitualPhaseAtSecond,
  handleTempleGesture,
  buildRitualCompletionEntry,
  isPillarRecorded,
} from './src/core/glassesRituals.mjs';
import {
  buildHydrationSummary,
  removeMealDraftItem,
  upsertRecentMeal,
  buildUserLabelMacroEntry,
  buildManualWorkoutEntry,
  summarizeWorkouts,
  buildSleepWindowEntry,
  computeSleepConsistency,
  BREATH_CADENCES,
  getBreathCadenceDuration,
  getBreathStepAtSecond,
  computeConnectionHabitStrength,
  isAccidentalEmptyConceptNote,
  classifyDatedExternalAqi,
  summarizeLabelMacros,
  buildSleepSchedule,
  STRESS_MEDITATION_AND_EYE_MODES,
  MEDITATION_SAFETY_NOTE,
  FICTIONAL_OWNERS_CIRCLE_PROMPTS,
  COMMUNITY_CONCEPT_DISCLAIMER,
  buildLocalCommunityCheckIn,
  buildSupplementEntry,
  STRESS_AUDIO_OPTIONS,
  buildStressCheckInEntry,
  buildMealOilNote,
  buildEatingWindowEntry,
} from './src/core/pillarFeatures.mjs';
import { createMealDraft } from './src/core/mealCheckIn.mjs';
import { parseRoutinePreferences, shortlistRoutines, STRETCH_ROUTINES } from './src/core/stretch3d.mjs';
import { renderStretchFigure3D } from './stretchCanvas.mjs';
import {
  NUTRIENT_FIELDS,
  parseOptionalNumber,
  computeNutritionSummary,
  DESTRESS_OPTIONS,
  buildEnvironmentEntry,
} from './src/core/wellnessModules.mjs';
import { detectLanguage } from './src/core/language.mjs';
import { probeRuntimeCapabilities } from './capabilities.mjs';
import { CameraFrameController } from './src/core/cameraCapture.mjs';
import { RelativeSoundController, buildSubjectiveSoundNote } from './src/core/soundMonitor.mjs';

const MODE_META = document.querySelector('meta[name="b-coach-mode"]')?.getAttribute('content');
const IS_LOOPBACK_HOST =
  typeof window !== 'undefined' &&
  /^(?:localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location?.hostname || '');
// Fail closed to static mode on any public host or when static-preview is declared,
// so static hosting makes zero startup /api/* backend probes.
const IS_STATIC_PREVIEW =
  MODE_META === 'static-preview' || !(MODE_META === 'local-server' && IS_LOOPBACK_HOST);
const FOLA_URL = './assets/demo/fola-screen-break-prerecorded.wav';
const FOLA_LABEL = 'Prerecorded Fola demo clip (static WAV, not dynamic speech)';
const FOLA_DEMO_TEXT = 'Namaste! Chalo ek chhota screen break lete hain. Look away for twenty seconds.';
const ADITI_URL = './assets/demo/sarvam-aditi-eye-break-prerecorded.mp3';
const ADITI_LABEL = 'Prerecorded Aditi demo clip (Sarvam Bulbul v4 Flash MP3, static audio, not dynamic TTS)';

const ORB_COPY = {
  'needs-consent': ['Enable mic', 'Mic is off. Turn on per-session consent below to talk (demo speech only).'],
  idle: ['Tap to talk', 'Your browser may send this audio to its speech provider. Demo speech only.'],
  listening: ['Listening… tap to stop', 'Speak a short fictional demo phrase.'],
  speaking: ['Speaking… tap to stop', 'Tap to stop the reply.'],
};

const memory = new MemoryStore(window.localStorage);
const costLog = new CostLog(window.localStorage);
const coach = new BWellnessCoach({ memoryStore: memory, costLog });
const agent = new WellnessAgent({ coach, memoryStore: memory, costLog });
const voicePack = new VoicePack();

const $ = (id) => document.getElementById(id);
const els = {
  connPill: $('conn-pill'),
  simOffline: $('sim-offline-toggle'),
  cloudConsent: $('cloud-consent-toggle'),
  micConsent: $('mic-consent-toggle'),
  cloudVoiceConsent: $('cloud-voice-consent-toggle'),
  cloudVoiceSelect: $('cloud-voice-select'),
  cloudVoiceStatus: $('cloud-voice-status'),
  sparkAiStatus: $('spark-ai-status'),
  sparkAiConsent: $('spark-ai-consent-toggle'),
  sparkAiPhrase: $('spark-ai-phrase-select'),
  btnSparkAiTts: $('btn-spark-ai-tts'),
  sparkAiTextSelect: $('spark-ai-text-select'),
  btnSparkAiText: $('btn-spark-ai-text'),
  sarvamStatus: $('sarvam-status'),
  sarvamConsent: $('sarvam-consent-toggle'),
  sarvamSampleSelect: $('sarvam-sample-select'),
  btnSarvamTtsDemo: $('btn-sarvam-tts-demo'),
  btnSarvamLlmDemo: $('btn-sarvam-llm-demo'),
  btnTtsToggle: $('btn-tts-toggle'),
  btnStopSpeech: $('btn-stop-speech'),
  btnPlayFola: $('btn-play-fola'),
  btnPlayAditi: $('btn-play-aditi'),
  btnGeminiDemoTts: $('btn-gemini-demo-tts'),
  voiceLocale: $('voice-locale'),
  chatThread: $('chat-thread'),
  chatForm: $('chat-form'),
  chatInput: $('chat-input'),
  btnMic: $('btn-mic'),
  voiceStatus: $('voice-status'),
  btnDemo: $('btn-demo-data'),
  btnClear: $('btn-clear-data'),
  btnCamera: $('btn-camera'),
  cameraPreview: $('camera-preview'),
  cameraPlaceholder: $('camera-placeholder'),
  cameraForm: $('camera-form'),
  cameraInput: $('camera-text-input'),
  pillarsGrid: $('pillars-grid'),
  demoBadge: $('demo-badge'),
  capabilitiesList: $('capabilities-list'),
  memoryCount: $('memory-count'),
  memoryList: $('memory-list'),
  btnExportLocal: $('btn-export-local'),
  syncQueueBadge: $('sync-queue-badge'),
  costSummary: $('cost-summary'),
  costLogBody: $('cost-log-body'),
  // HUD
  hudBrief: $('hud-brief'),
  hudMeter: $('hud-meter'),
  hudLive: $('hud-live'),
  btnHudAction: $('btn-hud-action'),
  btnHudSpeak: $('btn-hud-speak'),
  folaIntro: $('fola-intro-toggle'),
  eyeBreakClipSelect: $('eye-break-clip-select'),
  eyeBreak: $('eye-break'),
  eyeBreakRing: $('eye-break-ring'),
  eyeBreakCount: $('eye-break-count'),
  btnEyeBreakCancel: $('btn-eye-break-cancel'),
  btnOrb: $('btn-orb'),
  orbLabel: $('orb-label'),
  orbHint: $('orb-hint'),
  voiceChip: $('voice-chip'),
  // Local Meal Check-In
  btnOpenMealCheckIn: $('btn-open-meal-checkin'),
  mealForm: $('meal-form'),
  mealLabelSelect: $('meal-label-select'),
  mealPortionSelect: $('meal-portion-select'),
  mealItemsInput: $('meal-items-input'),
  mealFeedback: $('meal-feedback'),
  mealDraftBox: $('meal-draft-box'),
  mealDraftSummary: $('meal-draft-summary'),
  mealDraftUnknowns: $('meal-draft-unknowns'),
  mealDraftNext: $('meal-draft-next'),
  btnMealConfirm: $('btn-meal-confirm'),
  btnMealEdit: $('btn-meal-edit'),
  btnMealCancel: $('btn-meal-cancel'),
  // Camera status
  cameraStatusBadge: $('camera-status-badge'),
  // 3D Stretch Guide
  btnOpenStretchGuide: $('btn-open-stretch-guide'),
  stretchRefineForm: $('stretch-refine-form'),
  stretchQueryInput: $('stretch-query-input'),
  stretchPrefsChips: $('stretch-prefs-chips'),
  stretchShortlist: $('stretch-shortlist'),
  stretchCompareBody: $('stretch-compare-body'),
  stretchActiveTitle: $('stretch-active-title'),
  stretchFallbackToggle: $('stretch-fallback-toggle'),
  stretch3dStage: $('stretch-3d-stage'),
  stretchCanvas: $('stretch-canvas'),
  btn3dRotLeft: $('btn-3d-rot-left'),
  btn3dRotRight: $('btn-3d-rot-right'),
  btn3dReset: $('btn-3d-reset'),
  stretchStepTitle: $('stretch-step-title'),
  stretchStepCue: $('stretch-step-cue'),
  btnStretchPrev: $('btn-stretch-prev'),
  btnStretchPlay: $('btn-stretch-play'),
  btnStretchNext: $('btn-stretch-next'),
  btnStretchLog: $('btn-stretch-log'),
  // Nutrition
  nutritionSummaryGrid: $('nutrition-summary-grid'),
  nutritionForm: $('nutrition-form'),
  nutrProtein: $('nutr-protein'),
  nutrVitamins: $('nutr-vitamins'),
  nutrMinerals: $('nutr-minerals'),
  nutrOmega3: $('nutr-omega3'),
  btnSaveNutrTargets: $('btn-save-nutr-targets'),
  nutritionFeedback: $('nutrition-feedback'),
  // De-Stress
  destressOptions: $('destress-options'),
  destressCue: $('destress-cue'),
  btnDestressLog: $('btn-destress-log'),
  // Environment
  envStatusRow: $('env-status-row'),
  envForm: $('env-form'),
  envKind: $('env-kind'),
  envDate: $('env-date'),
  envReading: $('env-reading'),
  envSource: $('env-source'),
  envFeedback: $('env-feedback'),
  // Community
  communityForm: $('community-form'),
  communityInput: $('community-input'),
  communityList: $('community-list'),
};

let cameraStream = null;
let eyeBreakTimer = null;
let currentBrief = null;
let pendingMealDraft = null;

let playbackStatus = null;
const micController = new MicRecognitionController();
const speech = new SpeechController({
  onStateChange: ({ isSpeaking, activeLabel }) => {
    els.btnStopSpeech.disabled = !isSpeaking;
    if (isSpeaking && activeLabel) {
      playbackStatus = `Playing: ${activeLabel}`;
      els.voiceStatus.textContent = playbackStatus;
    } else if (!isSpeaking && playbackStatus) {
      if (els.voiceStatus.textContent === playbackStatus) {
        els.voiceStatus.textContent = 'Playback ended or stopped.';
      }
      playbackStatus = null;
    }
    updateVoiceChip({ isSpeaking, activeLabel });
    updateOrb();
  },
});
speech.setMuted(!memory.state.settings.voiceOutputEnabled);

function isEffectivelyOnline() {
  return navigator.onLine && !els.simOffline.checked;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Language of the most recent user turn, else profile preference, else English. */
function currentLang() {
  const conv = memory.state.conversation;
  for (let i = conv.length - 1; i >= 0; i -= 1) {
    if (conv[i].role === 'user' && conv[i].lang) return conv[i].lang;
  }
  return memory.state.profile?.preferredLang || 'en';
}

// ---------- Voice output ----------

function updateVoiceChip(activeState = null) {
  const isSpeaking = activeState ? Boolean(activeState.isSpeaking) : Boolean(speech?.isSpeaking);
  const activeLabel = activeState ? activeState.activeLabel : speech?.activeLabel;
  if (isSpeaking && activeLabel) {
    const isBrowserLocal = /^Browser-reported localService voice/i.test(activeLabel);
    els.voiceChip.textContent = isBrowserLocal
      ? `🔊 Speaking: ${activeLabel.replace(/^Browser-reported localService voice/, 'phone voice')}`
      : `🔊 Active audio: ${activeLabel} · browser voice idle`;
    return;
  }
  if (!memory.state.settings.voiceOutputEnabled) {
    els.voiceChip.textContent = '🔇 Voice out muted · replies stay text-only';
    return;
  }
  if (!('speechSynthesis' in window)) {
    els.voiceChip.textContent = 'Text-only replies (speechSynthesis not supported)';
    return;
  }
  const voice = selectLocalTtsVoice(window.speechSynthesis, speechLocaleFor(currentLang()));
  els.voiceChip.textContent = voice
    ? `🔊 Voice: ${voice.name || voice.lang} (on this phone)`
    : 'Text-only replies · no browser-reported local voice found';
}

/**
 * Recorded voice pack first (Sarvam, bundled audio), then the phone's own voice.
 * Personal replies are never in the pack, so they stay on the phone's voice.
 */
async function speakLocalFallback(text, lang, parts = null) {
  const name = memory.state.profile?.name;
  const spoken = [].concat(parts || text).map((t) => formatForSpeech(name && t.startsWith(`${name}, `) ? t.slice(name.length + 2) : t));
  const gen = speech.generation;
  const clips = speech.muted ? null : await voicePack.find(spoken).catch(() => null);
  if (speech.generation !== gen) return; // something newer started or Stop was pressed
  if (clips) {
    const played = await speech.playSequence(clips, voicePack.label);
    if (played) return;
  }
  const res = speech.speakText(text, lang);
  if (!res.spoken && res.reason === 'no_local_voice') {
    els.voiceStatus.textContent =
      'Text-only reply: no browser-reported localService voice available (not sending personal text to a network voice).';
  }
}

async function speakIfAvailable(text, lang, parts = null) {
  if (!memory.state.settings.voiceOutputEnabled) return;
  if (micController.isListening) return; // never talk over the user / into the mic

  if (!IS_STATIC_PREVIEW && els.cloudVoiceConsent?.checked) {
    if (!isEffectivelyOnline()) {
      els.voiceStatus.textContent = 'Offline: Gemini Voice unavailable — using local browser fallback.';
      speakLocalFallback(text, lang);
      return;
    }
    const cleanText = formatForSpeech(text);
    if (!cleanText) return;
    try {
      const voiceName = els.cloudVoiceSelect?.value || 'Fola';
      const resp = await fetch('/api/tts/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, voiceName, cloudVoiceConsent: true }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        els.voiceStatus.textContent = `Gemini Voice unavailable (${errData.code || resp.status}) — using local fallback.`;
        speakLocalFallback(text, lang);
        return;
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      await speech.playAudioUrl(objUrl, `Gemini Voice (${voiceName}, opt-in)`);
      return;
    } catch {
      els.voiceStatus.textContent = 'Gemini Voice request failed — using local fallback.';
      speakLocalFallback(text, lang);
      return;
    }
  }

  speakLocalFallback(text, lang, parts);
}

// ---------- Voice orb ----------

function updateOrb() {
  let state = 'needs-consent';
  if (micController.isListening) state = 'listening';
  else if (speech.isSpeaking) state = 'speaking';
  else if (micController.perSessionConsent) state = 'idle';
  const [label, hint] = ORB_COPY[state];
  els.btnOrb.dataset.state = state;
  els.orbLabel.textContent = label;
  els.btnOrb.setAttribute('aria-label', `Voice: ${label}`);
  els.orbHint.textContent = hint;
}

function resetMicButton() {
  els.btnMic.classList.remove('listening');
  els.btnMic.setAttribute('aria-pressed', 'false');
  els.btnMic.textContent = '🎙️ Speak';
  updateOrb();
}

function toggleListening() {
  speech.stopAll(); // avoid capturing our own reply in the mic
  const res = micController.start({
    locale: els.voiceLocale.value,
    onStart: () => {
      els.btnMic.classList.add('listening');
      els.btnMic.setAttribute('aria-pressed', 'true');
      els.btnMic.textContent = '⏹ Stop';
      els.voiceStatus.textContent = `Listening (${els.voiceLocale.value}) — demo speech only...`;
      updateOrb();
    },
    onResult: async (transcript) => {
      els.voiceStatus.textContent = `Heard: "${transcript}"`;
      micController.isListening = false;
      await submitMessage(transcript, 'voice');
    },
    onError: (errCode) => {
      resetMicButton();
      els.voiceStatus.textContent = `Mic error (${errCode}). Fallback: type in the box below.`;
      renderCapabilities();
    },
    onEnd: resetMicButton,
  });

  if (!res.started) {
    if (res.reason === 'mic_consent_off') {
      els.voiceStatus.textContent = 'Enable per-session Browser Mic consent first (use fictional demo speech only).';
    } else if (res.reason === 'insecure_context') {
      els.voiceStatus.textContent = 'Microphone requires localhost or CA-trusted HTTPS. Fallback: type below.';
      els.chatInput.focus();
    } else if (res.reason === 'speech_recognition_unsupported') {
      els.voiceStatus.textContent = 'Web SpeechRecognition is not supported in this browser. Fallback: type below.';
      els.chatInput.focus();
    } else if (res.reason === 'stopped_existing') {
      resetMicButton();
      els.voiceStatus.textContent = 'Stopped listening.';
    }
  }
  updateOrb();
}

const CORE_SIX_PILLAR_IDS = ['food', 'exercise', 'sleep', 'stress', 'belonging', 'environment'];

// ---------- HUD & eye break ----------

function renderHud() {
  currentBrief = coach.getBrief(currentLang());
  els.hudBrief.textContent = currentBrief.text;
  els.btnHudAction.textContent = currentBrief.actionLabel;

  const snap = memory.getTodaySnapshot();
  els.hudMeter.innerHTML = '';
  const briefPillars = CORE_SIX_PILLAR_IDS
    .map((id) => PILLARS.find((p) => p.id === id && NEXT_ACTION_PRIORITY.includes(p.id)))
    .filter(Boolean);
  for (const p of briefPillars) {
    const dot = document.createElement('span');
    dot.className = `meter-dot${snap[p.id].status === 'recorded' ? ' is-on' : ''}`;
    dot.title = `${p.label}: ${snap[p.id].status === 'recorded' ? 'has local entry today' : 'not logged today'}`;
    dot.textContent = p.icon;
    els.hudMeter.appendChild(dot);
  }
  els.hudMeter.setAttribute(
    'aria-label',
    `${currentBrief.loggedCount} of ${currentBrief.total} core wellness pillars have local entries today`
  );
}

function updateEyeBreakUI(remaining) {
  els.eyeBreakCount.textContent = String(Math.max(0, remaining));
  els.eyeBreakRing.style.setProperty('--p', String((EYE_BREAK_SECONDS - remaining) / EYE_BREAK_SECONDS));
}

function stopEyeBreakTimer() {
  if (eyeBreakTimer) clearInterval(eyeBreakTimer);
  eyeBreakTimer = null;
  els.eyeBreak.hidden = true;
  updateEyeBreakUI(EYE_BREAK_SECONDS);
  els.btnHudAction.disabled = false;
}

function startEyeBreak() {
  if (eyeBreakTimer) return;
  let remaining = EYE_BREAK_SECONDS;
  els.eyeBreak.hidden = false;
  els.btnHudAction.disabled = true;
  updateEyeBreakUI(remaining);
  els.hudLive.textContent = `Eye break started. Look about 20 feet away for ${EYE_BREAK_SECONDS} seconds.`;
  if (els.folaIntro.checked && memory.state.settings.voiceOutputEnabled) {
    const clip = els.eyeBreakClipSelect?.value === 'aditi'
      ? { url: ADITI_URL, label: ADITI_LABEL }
      : { url: FOLA_URL, label: FOLA_LABEL };
    speech.playAudioUrl(clip.url, clip.label);
  }
  eyeBreakTimer = setInterval(() => {
    remaining -= 1;
    updateEyeBreakUI(remaining);
    if (remaining <= 0) finishEyeBreak();
  }, 1000);
  els.btnEyeBreakCancel.focus();
}

function finishEyeBreak() {
  stopEyeBreakTimer();
  const res = coach.completeEyeBreak({ isOnline: isEffectivelyOnline(), lang: currentLang() });
  els.hudLive.textContent = 'Eye break complete.';
  renderAll();
  speakIfAvailable(res.reply, res.lang);
  els.btnHudAction.focus();
}

// ---------- Rendering ----------

async function renderCapabilities() {
  const caps = await probeRuntimeCapabilities();
  els.capabilitiesList.innerHTML = '';
  for (const c of caps) {
    const row = document.createElement('div');
    row.className = 'cap-row';
    const badgeClass =
      c.status === 'available'
        ? 'prov-ok'
        : c.status === 'unavailable-hardware' || c.status === 'unavailable'
        ? 'prov-unavail'
        : 'prov-warn';
    row.innerHTML = `
      <div class="cap-head">
        <strong>${escapeHtml(c.label)}</strong>
        <span class="prov ${badgeClass}">${escapeHtml(c.status)}</span>
      </div>
      <div class="cap-detail">${escapeHtml(c.detail)}</div>
    `;
    els.capabilitiesList.appendChild(row);
  }
}

// Incremental chat rendering so screen readers announce only new messages.
const renderedMsgIds = new Set();

function makeBubble(msg) {
  const div = document.createElement('div');
  div.className = `bubble ${msg.role === 'user' ? 'bubble-user' : 'bubble-assistant'}`;
  div.textContent = msg.text;
  const meta = document.createElement('span');
  meta.className = 'bubble-meta';
  const when = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
  meta.textContent = msg.role === 'user' ? when : `${/internet/.test(msg.route) ? 'Used the internet' : 'On this phone'} · ${when}`;
  meta.title = `${msg.route} · ${msg.lang} · ${msg.provenance}`;
  div.appendChild(meta);
  if (Array.isArray(msg.trace) && msg.trace.length) {
    const box = document.createElement('details');
    box.className = 'agent-trace';
    const head = document.createElement('summary');
    head.textContent = msg.trace.some((s) => s.where === 'internet') ? 'How I decided · used the internet' : 'How I decided · stayed on this phone';
    box.appendChild(head);
    const list = document.createElement('ol');
    for (const s of msg.trace) {
      const li = document.createElement('li');
      li.textContent = `${s.stage}: ${s.detail}${s.status === 'ok' ? '' : ` (${s.status})`}`;
      list.appendChild(li);
    }
    box.appendChild(list);
    div.appendChild(box);
  }
  return div;
}

function renderChat() {
  const conv = memory.state.conversation;
  const needsRebuild = conv.length === 0 || (renderedMsgIds.size > 0 && !renderedMsgIds.has(conv[0].id));
  if (needsRebuild) {
    renderedMsgIds.clear();
    els.chatThread.innerHTML = '';
  }
  if (conv.length === 0) {
    const welcome = document.createElement('div');
    welcome.className = 'bubble bubble-assistant';
    welcome.innerHTML = `Namaste! I'm your <strong>B Wellness Coach</strong>. Ask <em>"What next?"</em>, log a habit, or start the eye break above. Typed entries stay on-device; browser mic is OFF until you opt in for this session.<span class="bubble-meta">on-device · provenance: system-greeting</span>`;
    els.chatThread.appendChild(welcome);
    return;
  }
  for (const msg of conv) {
    if (renderedMsgIds.has(msg.id)) continue;
    renderedMsgIds.add(msg.id);
    els.chatThread.appendChild(makeBubble(msg));
  }
  els.chatThread.scrollTop = els.chatThread.scrollHeight;
}

function renderPillars() {
  const snap = memory.getPillarSnapshot();
  els.pillarsGrid.innerHTML = '';
  els.demoBadge.hidden = !memory.state.profile.isFictionalDemo;

  const ordered = [
    ...CORE_SIX_PILLAR_IDS.map((id) => PILLARS.find((p) => p.id === id)).filter(Boolean),
    ...PILLARS.filter((p) => !CORE_SIX_PILLAR_IDS.includes(p.id)),
  ];

  for (const p of ordered) {
    const isCoreSix = CORE_SIX_PILLAR_IDS.includes(p.id);
    const item = snap[p.id];
    const card = document.createElement('div');
    card.className = `pillar-card${item.status === 'recorded' ? ' is-recorded' : ''}`;
    const provClass =
      item.provenance === 'unknown'
        ? 'prov-unknown'
        : item.provenance === 'camera-ocr-stub'
        ? 'prov-camera'
        : 'prov-ok';
    const roleTag = isCoreSix
      ? '<span class="prov prov-camera">Core Pillar</span>'
      : '<span class="prov prov-unknown">Supporting Note (Legacy)</span>';
    card.innerHTML = `
      <div class="pillar-title">${p.icon} ${p.label} ${roleTag}</div>
      <div class="pillar-summary">${item.latest ? escapeHtml(item.latest.summary) : 'Unknown — not yet logged'}</div>
      <div><span class="prov ${provClass}">${escapeHtml(item.provenance)}</span></div>
    `;
    els.pillarsGrid.appendChild(card);
  }
}

function renderMemoryInspector() {
  const entries = memory.state.entries;
  els.memoryCount.textContent = `${entries.length} local entry(ies)`;
  els.memoryList.innerHTML = '';

  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'micro-status';
    li.textContent = 'No wellness entries logged yet.';
    els.memoryList.appendChild(li);
    return;
  }

  for (const e of entries.slice(0, 25)) {
    const li = document.createElement('li');
    li.className = 'memory-item';
    li.innerHTML = `
      <div>
        <strong>${escapeHtml(e.pillar)}</strong>: ${escapeHtml(e.summary)}
        <div class="micro-status">${escapeHtml(e.provenance)}${e.localOnly ? ' · local-only' : ''}${e.isDemo ? ' · fictional-demo' : ''}</div>
      </div>
    `;
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-ghost';
    delBtn.textContent = 'Delete';
    delBtn.setAttribute('aria-label', `Delete ${e.pillar} entry`);
    delBtn.addEventListener('click', () => {
      memory.deleteEntry(e.id);
      renderAll();
    });
    li.appendChild(delBtn);
    els.memoryList.appendChild(li);
  }
}

function renderCostLog() {
  const sum = costLog.summary();
  els.syncQueueBadge.textContent = `Saved on this phone: ${memory.state.entries.length + (memory.state.facts || []).length}`;

  els.costSummary.innerHTML = `
    <div class="metric-box"><div class="metric-label">Total Turns</div><div class="metric-val">${sum.totalTurns}</div></div>
    <div class="metric-box"><div class="metric-label">On-Device %</div><div class="metric-val">${sum.localFirstPct}%</div></div>
    <div class="metric-box"><div class="metric-label">Internet Calls</div><div class="metric-val">${sum.internetCalls}</div></div>
    <div class="metric-box"><div class="metric-label">Total Cost</div><div class="metric-val">₹${(sum.totalEstimatedUsd * 85).toFixed(2)}</div></div>
    <div class="metric-box"><div class="metric-label">Avg Local Latency</div><div class="metric-val">${sum.avgLocalLatencyMs} ms</div></div>
  `;

  els.costLogBody.innerHTML = '';
  for (const rec of costLog.records.slice(0, 20)) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(rec.route)}${rec.isStub ? ' (stub)' : ''}</td>
      <td>${escapeHtml(rec.connectivity || '—')}</td>
      <td>${escapeHtml(rec.language || '—')}</td>
      <td>${rec.latencyMs} ms</td>
      <td>₹${(rec.estimatedCostUsd * 85).toFixed(2)}</td>
      <td>${escapeHtml(rec.reason)}${rec.redactionsCount ? ` · redacted:${rec.redactionsCount}` : ''}</td>
    `;
    els.costLogBody.appendChild(tr);
  }
}

function renderEyeTest() {
  const box = $('eye-test-status');
  if (!box) return;
  const st = eyeTestStatus(memory.state.settings.lastEyeTest);
  box.textContent = st.known ? eyeTestReply(st).replace(' You can find one near you in the Lenskart store locator.', '') : 'Not set. Add the month of your last eye test to get a yearly reminder.';
  box.className = `micro-status${st.overdue ? ' eye-test-overdue' : ''}`;
  const link = $('eye-test-store');
  if (link) link.hidden = !(st.overdue || st.dueSoon);
}

function renderAll() {
  renderEyeTest();
  renderEyeCard();
  els.cloudConsent.checked = memory.state.settings.cloudConsent;
  const ttsOn = memory.state.settings.voiceOutputEnabled;
  els.btnTtsToggle.setAttribute('aria-pressed', String(ttsOn));
  els.btnTtsToggle.textContent = ttsOn ? '🔊 Voice Out: ON' : '🔇 Voice Out: OFF';
  renderHud();
  renderGlassesRitualDeck();
  renderChat();
  renderPillars();
  renderNutrition();
  renderEnvironment();
  renderCommunity();
  renderPillarPowerTools();
  renderMemoryInspector();
  renderCostLog();
  updateVoiceChip();
  updateOrb();
}

function updateConnectivityUI() {
  const online = isEffectivelyOnline();
  els.connPill.textContent = online ? '● Online' : '● Offline (Local Continuity)';
  els.connPill.className = `pill ${online ? 'pill-online' : 'pill-offline'}`;

  if (online && memory.state.pendingSyncQueue.length > 0 && memory.state.settings.cloudConsent) {
    memory.flushSyncQueue({ isOnline: true }); // clears a local marker only; nothing is uploaded
  }
  renderAll();
}

async function submitMessage(text, inputMode = 'text') {
  if (!text.trim()) return;
  const res = await agent.handle({ text, inputMode, isOnline: isEffectivelyOnline() });
  renderAll();
  if (res.urgent) {
    // Never send an urgent message to a cloud voice; use the on-device voice or text only.
    speech.stopAll();
    showUrgentHelp(res.urgent, res.reply);
    if (memory.state.settings.voiceOutputEnabled) speakLocalFallback(res.reply, res.lang);
    return;
  }
  if (res.action === 'start-blink') startBlinkSession(res.reply);
  else speakIfAvailable(res.reply, res.lang, res.parts);
  if (res.action === 'show-summary') {
    $('eye-summary').open = true;
    $('eye-summary').scrollIntoView?.({ block: 'center' });
  }
}

// A panel with call buttons, so the numbers are never scrolled out of view.
function showUrgentHelp(kind, reply) {
  const box = $('urgent-help');
  if (!box) return;
  $('urgent-help-text').textContent = reply;
  $('urgent-help-counsellor').hidden = kind !== 'self-harm';
  box.hidden = false;
  box.focus?.({ preventScroll: true });
  box.scrollIntoView?.({ block: 'center' });
}

// Notes typed into any other form get the same urgent-help check, on-device.
document.addEventListener?.('submit', (e) => {
  if (!e.target?.querySelectorAll || e.target === els.chatForm || e.target === els.cameraForm) return;
  const typed = [...e.target.querySelectorAll('input:not([type]), input[type="text"], textarea')].map((i) => i.value).join('. ');
  const urgent = detectUrgentHelp(typed);
  if (urgent) showUrgentHelp(urgent.kind, urgent.reply);
}, true);
$('btn-urgent-help-close')?.addEventListener('click', () => { $('urgent-help').hidden = true; });

async function submitCameraText(rawText) {
  if (!rawText.trim()) return;
  const res = agent.handleCameraText(rawText, { isOnline: isEffectivelyOnline() });
  if ($('photo-read-result')) $('photo-read-result').textContent = res.reply;
  renderAll();
  speakIfAvailable(res.reply, res.lang);
}

// ---------- Event listeners ----------

els.chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const val = els.chatInput.value;
  els.chatInput.value = '';
  els.chatInput.placeholder = 'Type here (stays on-device)...';
  await submitMessage(val, 'text');
});

els.cameraForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const val = els.cameraInput.value;
  els.cameraInput.value = '';
  await submitCameraText(val);
});

document.querySelectorAll('[data-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => submitMessage(btn.dataset.prompt, 'text'));
});

document.querySelectorAll('[data-camera]').forEach((btn) => {
  btn.addEventListener('click', () => submitCameraText(btn.dataset.camera));
});

// Accessible segmented workspace tabs (Coach | 6 Pillars | Camera | Trust & Cost)
const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
const tabPanels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

function activateTab(tabId) {
  if (tabId !== 'camera' && typeof stopCameraTracks === 'function') {
    stopCameraTracks('Camera: Stopped on tab exit (all tracks released)', { discard: true });
  }
  if (tabId !== 'pillars' && typeof stopSoundCheck === 'function') {
    stopSoundCheck('Sound Meter: Stopped on tab exit (this tab\'s mic track stopped)');
  }
  for (const btn of tabButtons) {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute('tabindex', active ? '0' : '-1');
  }
  for (const panel of tabPanels) {
    panel.hidden = panel.id !== `panel-${tabId}`;
  }
}

for (let i = 0; i < tabButtons.length; i += 1) {
  const btn = tabButtons[i];
  btn.addEventListener('click', () => activateTab(btn.dataset.tab));
  btn.addEventListener('keydown', (e) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (i + 1) % tabButtons.length;
    else if (e.key === 'ArrowLeft') nextIdx = (i - 1 + tabButtons.length) % tabButtons.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabButtons.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      activateTab(tabButtons[nextIdx].dataset.tab);
      tabButtons[nextIdx].focus();
    }
  });
}

// ---------- Local Meal Check-In ----------

function clearMealDraft({ resetInput = false } = {}) {
  pendingMealDraft = null;
  els.mealDraftBox.hidden = true;
  els.mealDraftSummary.textContent = '';
  els.mealDraftUnknowns.textContent = '';
  els.mealDraftNext.textContent = '';
  if (resetInput) {
    els.mealItemsInput.value = '';
    els.mealPortionSelect.value = 'unspecified';
  }
}

if (els.btnOpenMealCheckIn) {
  els.btnOpenMealCheckIn.addEventListener('click', () => {
    activateTab('pillars');
    els.mealItemsInput.focus();
  });
}

if (els.mealForm) {
  const invalidateMealDraft = () => {
    if (!pendingMealDraft) return;
    clearMealDraft();
    els.mealFeedback.textContent = 'Meal changed. Review it again before saving.';
  };
  els.mealForm.addEventListener('input', invalidateMealDraft);
  els.mealForm.addEventListener('change', invalidateMealDraft);
  els.mealForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const rawItems = els.mealItemsInput.value;
    const lang = detectLanguage(rawItems || '') || currentLang();
    const draft = createMealDraft({
      itemsText: rawItems,
      mealLabel: els.mealLabelSelect.value,
      portion: els.mealPortionSelect.value,
      lang,
    });

    if (!draft.valid) {
      clearMealDraft();
      els.mealFeedback.textContent = draft.prompt;
      els.mealItemsInput.focus();
      return;
    }

    pendingMealDraft = draft;
    const oilNote = buildMealOilNote({
      oilType: $('meal-oil-type')?.value,
      oilAmount: $('meal-oil-amount')?.value,
      oilBasis: $('meal-oil-basis')?.value,
    });
    pendingMealDraft.oilNote = oilNote;
    els.mealFeedback.textContent = 'Review ready below; not saved yet.';
    const oilSuffix = oilNote.skipped ? '' : ` · ${oilNote.summary}`;
    els.mealDraftSummary.textContent = `${draft.mealLabel}: ${draft.foods.join(', ')} (rough portion: ${draft.portion}; provenance: ${draft.provenance})${oilSuffix}`;
    const draftItemsEl = $('meal-draft-items');
    if (draftItemsEl) {
      draftItemsEl.innerHTML = draft.foods.map(
        (food, idx) => `<span class="chip" role="listitem">${escapeHtml(food)} · <span class="micro-status">kcal unknown</span> <button class="btn-link" type="button" data-remove-meal-idx="${idx}" aria-label="Remove ${escapeHtml(food)}">×</button></span>`,
      ).join('');
    }
    els.mealDraftUnknowns.textContent = draft.unknowns.join(' ');
    els.mealDraftNext.textContent = draft.nextStep;
    els.mealDraftBox.hidden = false;
  });

  $('meal-draft-items')?.addEventListener('click', (e) => {
    const rmBtn = e.target.closest('[data-remove-meal-idx]');
    if (!rmBtn || !pendingMealDraft) return;
    const prevOilNote = pendingMealDraft.oilNote;
    const idx = Number(rmBtn.dataset.removeMealIdx);
    const updated = removeMealDraftItem(pendingMealDraft.foods, idx);
    els.mealItemsInput.value = updated.itemsText;
    if (updated.empty) {
      clearMealDraft({ resetInput: true });
      els.mealFeedback.textContent = 'All items removed from draft — nothing logged.';
      els.mealItemsInput.focus();
      return;
    }
    const nextDraft = createMealDraft({
      itemsText: updated.itemsText,
      mealLabel: els.mealLabelSelect.value,
      portion: els.mealPortionSelect.value,
      lang: detectLanguage(updated.itemsText) || currentLang(),
    });
    if (!nextDraft.valid) {
      clearMealDraft();
      els.mealFeedback.textContent = nextDraft.prompt;
      return;
    }
    nextDraft.oilNote = prevOilNote;
    pendingMealDraft = nextDraft;
    const oilSuffix = prevOilNote && !prevOilNote.skipped ? ` · ${prevOilNote.summary}` : '';
    els.mealDraftSummary.textContent = `${nextDraft.mealLabel}: ${nextDraft.foods.join(', ')} (rough portion: ${nextDraft.portion}; provenance: ${nextDraft.provenance})${oilSuffix}`;
    const draftItemsEl = $('meal-draft-items');
    if (draftItemsEl) {
      draftItemsEl.innerHTML = nextDraft.foods.map(
        (food, i) => `<span class="chip" role="listitem">${escapeHtml(food)} · <span class="micro-status">kcal unknown</span> <button class="btn-link" type="button" data-remove-meal-idx="${i}" aria-label="Remove ${escapeHtml(food)}">×</button></span>`,
      ).join('');
    }
    els.mealDraftUnknowns.textContent = nextDraft.unknowns.join(' ');
    els.mealDraftNext.textContent = nextDraft.nextStep;
    els.mealFeedback.textContent = 'Item removed from draft — review updated, not saved yet.';
  });

  els.btnMealEdit.addEventListener('click', () => {
    els.mealDraftBox.hidden = true;
    els.mealFeedback.textContent = 'Edit your foods or rough portion above, then tap Review Meal.';
    els.mealItemsInput.focus();
  });

  els.btnMealCancel.addEventListener('click', () => {
    clearMealDraft({ resetInput: true });
    if ($('meal-oil-type')) $('meal-oil-type').value = 'unspecified';
    if ($('meal-oil-amount')) $('meal-oil-amount').value = '';
    if (typeof discardMealPhotoRef === 'function') discardMealPhotoRef();
    els.mealFeedback.textContent = 'Meal check-in cancelled — nothing logged.';
  $('btn-meal-review').focus();
  });

  els.btnMealConfirm.addEventListener('click', () => {
    if (!pendingMealDraft || !pendingMealDraft.valid) return;
    const oilNote = pendingMealDraft.oilNote;
    if ($('meal-oil-type')) $('meal-oil-type').value = 'unspecified';
    if ($('meal-oil-amount')) $('meal-oil-amount').value = '';
    if (typeof discardMealPhotoRef === 'function') discardMealPhotoRef();
    const confirmedForRecent = {
      mealLabel: pendingMealDraft.mealLabel,
      portion: pendingMealDraft.portion,
      itemsText: pendingMealDraft.foods.join(', '),
    };
    const res = coach.confirmMealCheckIn(pendingMealDraft, { isOnline: isEffectivelyOnline() });
    if (res?.entry && oilNote && !oilNote.skipped) {
      res.entry.summary = `${res.entry.summary} · ${oilNote.summary}`;
      memory.persist?.();
    }
    if (res && typeof pillarToolsState !== 'undefined') {
      pillarToolsState.recentMeals = upsertRecentMeal(pillarToolsState.recentMeals, confirmedForRecent);
      savePillarToolsState();
    }
    clearMealDraft({ resetInput: true });
    els.mealFeedback.textContent = `Saved locally under Food (${res.provenance}). ${res.nextStep}`;
    renderAll();
    speakIfAvailable(res.reply, res.lang);
  $('btn-meal-review').focus();
  });
}

els.btnHudAction.addEventListener('click', () => {
  if (!currentBrief) return;
  if (currentBrief.actionType === 'eye-break') {
    startEyeBreak();
  } else {
    // Never auto-log: just invite the user to say/type their own entry.
    els.chatInput.placeholder = `e.g. "${currentBrief.examplePrompt}"`;
    els.chatInput.focus();
    els.voiceStatus.textContent = 'Type (or say, with mic consent) your own entry — nothing is logged automatically.';
  }
});

els.btnHudSpeak.addEventListener('click', () => {
  if (!currentBrief) return;
  if (!memory.state.settings.voiceOutputEnabled) {
    els.voiceStatus.textContent = 'Voice out is muted. Unmute to hear the brief.';
    return;
  }
  speakIfAvailable(currentBrief.text, currentBrief.lang);
});

els.btnEyeBreakCancel.addEventListener('click', () => {
  stopEyeBreakTimer();
  speech.stopAll();
  els.hudLive.textContent = 'Eye break cancelled. Nothing was logged.';
  els.voiceStatus.textContent = 'Eye break cancelled — nothing logged.';
  els.btnHudAction.focus();
});

els.btnOrb.addEventListener('click', () => {
  if (speech.isSpeaking) {
    speech.stopAll();
    els.voiceStatus.textContent = 'Stopped active audio.';
    return;
  }
  if (!micController.perSessionConsent) {
    els.micConsent.scrollIntoView({ behavior: 'smooth', block: 'center' });
    els.micConsent.focus();
    els.voiceStatus.textContent =
      'Mic is off. Read the note, then tick "Allow Browser Mic for this session" to talk (demo speech only).';
    return;
  }
  toggleListening();
});

els.simOffline.addEventListener('change', updateConnectivityUI);
window.addEventListener('online', updateConnectivityUI);
window.addEventListener('offline', updateConnectivityUI);

els.cloudConsent.addEventListener('change', () => {
  memory.setCloudConsent(els.cloudConsent.checked);
  updateConnectivityUI();
});

els.btnTtsToggle.addEventListener('click', () => {
  const next = !memory.state.settings.voiceOutputEnabled;
  memory.setVoiceOutputEnabled(next);
  speech.setMuted(!next);
  renderAll();
});

els.btnStopSpeech.addEventListener('click', () => {
  speech.stopAll();
  els.voiceStatus.textContent = 'Stopped active audio.';
});

els.btnPlayFola.addEventListener('click', async () => {
  const res = await speech.playAudioUrl(FOLA_URL, FOLA_LABEL);
  if (!res.played) {
    els.voiceStatus.textContent = `Prerecorded Fola playback failed (${res.error}).`;
  }
});

if (els.btnPlayAditi) {
  els.btnPlayAditi.addEventListener('click', async () => {
    const res = await speech.playAudioUrl(ADITI_URL, ADITI_LABEL);
    if (!res.played) {
      els.voiceStatus.textContent = `Prerecorded Aditi playback failed (${res.error}).`;
    }
  });
}

const firebaseAiTts = createFirebaseAiLogicTtsClient(); // Disabled/unconfigured by default

if (IS_STATIC_PREVIEW || !els.btnGeminiDemoTts) {
  // Static hosting has no server: live/mock server Gemini TTS is unavailable and makes no network calls.
  if (els.cloudVoiceConsent) {
    els.cloudVoiceConsent.disabled = true;
    els.cloudVoiceConsent.checked = false;
  }
  if (els.cloudVoiceSelect) els.cloudVoiceSelect.disabled = true;
  if (els.cloudVoiceStatus) {
    els.cloudVoiceStatus.textContent = 'Gemini Voice: Unavailable in static preview (no server)';
    els.cloudVoiceStatus.className = 'prov prov-unavail';
  }
  if (els.btnGeminiDemoTts) {
    els.btnGeminiDemoTts.disabled = true;
    els.btnGeminiDemoTts.addEventListener('click', () => {
      els.voiceStatus.textContent = 'Server-side Gemini TTS is unavailable in static preview.';
    });
  }
  // Spark Firebase AI Logic Free-Tier demo path (remains disabled until SDK + App Check are set up)
  if (els.sparkAiStatus) {
    els.sparkAiStatus.textContent = firebaseAiTts.getStatusText();
  }
  if (els.sparkAiConsent) {
    els.sparkAiConsent.checked = false;
    els.sparkAiConsent.disabled = !firebaseAiTts.isConfigured;
  }
  if (els.btnSparkAiTts) {
    els.btnSparkAiTts.disabled = !firebaseAiTts.isConfigured;
    els.btnSparkAiTts.addEventListener('click', async () => {
      const phraseId = els.sparkAiPhrase?.value || 'screen-break-hinglish';
      const res = await firebaseAiTts.synthesizeFreeTierDemo({
        phraseId,
        voiceName: 'Fola',
        freeTierConsent: Boolean(els.sparkAiConsent?.checked),
      });
      if (!res.ok) {
        els.voiceStatus.textContent = res.error;
        const fallbackText = FREE_TIER_DEMO_PHRASES[phraseId]?.text || FOLA_DEMO_TEXT;
        speakLocalFallback(fallbackText, FREE_TIER_DEMO_PHRASES[phraseId]?.lang || 'hinglish');
      }
    });
  }
  if (els.btnSparkAiText) {
    els.btnSparkAiText.disabled = !firebaseAiTts.isTextConfigured;
    els.btnSparkAiText.addEventListener('click', async () => {
      const promptId = els.sparkAiTextSelect?.value || 'eye-break-reflection';
      const res = await firebaseAiTts.generateFreeTierTextDemo({
        promptId,
        freeTierConsent: Boolean(els.sparkAiConsent?.checked),
      });
      if (!res.ok) {
        const fbText = res.fallbackText || FREE_TIER_TEXT_PROMPTS[promptId]?.localFallback || '';
        els.voiceStatus.textContent = `${res.error} ${fbText ? `Local fallback: "${fbText}"` : ''}`;
      }
    });
  }
  if (els.sarvamStatus) {
    els.sarvamStatus.textContent = 'Sarvam Voice & LLM: Unavailable in static preview (requires backend proxy)';
    els.sarvamStatus.className = 'prov prov-unavail';
  }
  if (els.sarvamConsent) {
    els.sarvamConsent.checked = false;
    els.sarvamConsent.disabled = true;
  }
  if (els.btnSarvamTtsDemo) els.btnSarvamTtsDemo.disabled = true;
  if (els.btnSarvamLlmDemo) els.btnSarvamLlmDemo.disabled = true;
} else {
  // Probe Sarvam server flag/status (disabled by default; never exposes keys)
  fetch('/api/sarvam/status')
    .then((r) => (r.ok ? r.json() : null))
    .then((meta) => {
      const active = Boolean(meta?.enabledByFlag && meta?.configured);
      if (els.sarvamStatus) {
        els.sarvamStatus.textContent = active
          ? 'Sarvam Demo: Ready on loopback (opt-in OFF by default)'
          : 'Sarvam Demo: Disabled by default (set SARVAM_ENABLE_DEMO=true & SARVAM_API_KEY on server)';
        els.sarvamStatus.className = active ? 'prov prov-ok' : 'prov prov-unavail';
      }
      if (els.sarvamConsent) {
        els.sarvamConsent.checked = false;
        els.sarvamConsent.disabled = !active;
      }
    })
    .catch(() => {});

  if (els.sarvamConsent) {
    els.sarvamConsent.addEventListener('change', () => {
      const on = Boolean(els.sarvamConsent.checked);
      if (els.btnSarvamTtsDemo) els.btnSarvamTtsDemo.disabled = !on;
      if (els.btnSarvamLlmDemo) els.btnSarvamLlmDemo.disabled = !on;
    });
  }

  if (els.btnSarvamTtsDemo) {
    els.btnSarvamTtsDemo.addEventListener('click', async () => {
      if (!els.sarvamConsent?.checked) return;
      const phraseId = els.sarvamSampleSelect?.value || 'screen-break-hinglish';
      try {
        const resp = await fetch('/api/sarvam/tts/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phraseId, sarvamConsent: true }),
        });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          els.voiceStatus.textContent = `Sarvam TTS unavailable (${err.code || resp.status}) — using local fallback.`;
          speakLocalFallback(FOLA_DEMO_TEXT, 'hinglish');
          return;
        }
        const blob = await resp.blob();
        await speech.playAudioUrl(URL.createObjectURL(blob), 'Sarvam TTS fictional demo');
      } catch {
        els.voiceStatus.textContent = 'Sarvam TTS request failed — using local fallback.';
        speakLocalFallback(FOLA_DEMO_TEXT, 'hinglish');
      }
    });
  }

  if (els.btnSarvamLlmDemo) {
    els.btnSarvamLlmDemo.addEventListener('click', async () => {
      if (!els.sarvamConsent?.checked) return;
      try {
        const resp = await fetch('/api/sarvam/llm/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ promptId: 'eye-break-reflection', sarvamConsent: true }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          els.voiceStatus.textContent = `Sarvam LLM unavailable (${data.code || resp.status}) — local fallback: ${data.fallbackText || 'Take a 20-sec eye break.'}`;
          return;
        }
        els.voiceStatus.textContent = `Sarvam LLM (fictional demo): ${data.text}`;
      } catch {
        els.voiceStatus.textContent = 'Sarvam LLM request failed — using local guidance.';
      }
    });
  }
  // Probe server configuration state honestly (never exposes keys)
  fetch('/api/tts/demo')
    .then((r) => (r.ok ? r.json() : null))
    .then((meta) => {
      if (!els.cloudVoiceStatus) return;
      if (meta?.configured) {
        els.cloudVoiceStatus.textContent = 'Gemini Voice: Server ready (opt-in OFF by default)';
        els.cloudVoiceStatus.className = 'prov prov-ok';
  } else {
        els.cloudVoiceStatus.textContent = 'Gemini Voice: Setup needed (server GEMINI_API_KEY not set — using local fallback)';
        els.cloudVoiceStatus.className = 'prov prov-warn';
      }
    })
    .catch(() => {
      if (els.cloudVoiceStatus) {
        els.cloudVoiceStatus.textContent = 'Gemini Voice: Server unreachable (using local fallback)';
        els.cloudVoiceStatus.className = 'prov prov-unavail';
      }
    });

  els.cloudVoiceConsent.addEventListener('change', () => {
    els.btnGeminiDemoTts.disabled = !els.cloudVoiceConsent.checked;
    els.voiceStatus.textContent = els.cloudVoiceConsent.checked
      ? 'Google Gemini Voice opt-in ON: spoken replies will be sent to Google via this server.'
      : 'Google Gemini Voice opt-in OFF: using local browser voice or text only.';
  });

  els.btnGeminiDemoTts.addEventListener('click', async () => {
    if (!els.cloudVoiceConsent.checked) {
      els.voiceStatus.textContent = 'Google Gemini Voice opt-in is OFF. Staying local.';
      return;
    }
    if (!isEffectivelyOnline()) {
      els.voiceStatus.textContent = 'Offline: cannot reach server Gemini TTS; falling back to local voice.';
      speakLocalFallback(FOLA_DEMO_TEXT, 'hinglish');
      return;
    }
    try {
      const voiceName = els.cloudVoiceSelect?.value || 'Fola';
      // Only a hard-coded, fictional, nonpersonal demo ID is sent — never user text or audio.
      const resp = await fetch('/api/tts/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoId: 'screen-break-hinglish', voiceName, cloudVoiceConsent: true }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        els.voiceStatus.textContent = `Gemini TTS unavailable (${errData.code || resp.status}): ${errData.error || 'falling back to local voice.'}`;
        speakLocalFallback(FOLA_DEMO_TEXT, 'hinglish');
        return;
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      await speech.playAudioUrl(objUrl, `Gemini TTS allowlisted demo (${voiceName})`);
    } catch {
      els.voiceStatus.textContent = 'Gemini TTS request failed; falling back to local voice.';
      speakLocalFallback(FOLA_DEMO_TEXT, 'hinglish');
    }
  });
}

els.btnDemo.addEventListener('click', () => {
  memory.loadFictionalDemo();
  els.voiceStatus.textContent = 'Loaded fictional demo data (Aarav) — zero real health data.';
  renderAll();
});

els.btnClear.addEventListener('click', () => {
  let approved = false;
  try {
    approved = typeof window.confirm === 'function' && window.confirm('Delete saved entries, conversation, profile, settings, cost logs, and water, food label, workout, sleep and supplement logs in this browser? Unsaved check-in drafts will also be discarded. Downloaded exports remain. Stop the mic and finish any active turn before resetting. This cannot be undone.');
  } catch {}
  if (!approved) {
    els.voiceStatus.textContent = 'Reset cancelled; local data kept.';
    return;
  }
  clearMealDraft({ resetInput: true });
  els.mealFeedback.textContent = '';
  resetPillarCheckIn();
  els.chatInput.value = '';
  els.cameraInput.value = '';
  stopEyeBreakTimer();
  stopBlinkSession();
  stopRitualTimerOnly();
  stopBreathTimer();
  if ($('urgent-help')) $('urgent-help').hidden = true;
  speech.stopAll();
  memory.clearAll();
  costLog.clear();
  pillarToolsState = emptyPillarToolsState();
  savePillarToolsState();
  let persisted = false;
  try {
    persisted = window.localStorage.getItem(memory.storageKey) === JSON.stringify(memory.state)
      && window.localStorage.getItem(costLog.storageKey) === JSON.stringify(costLog.records)
      && window.localStorage.getItem(PILLAR_TOOLS_STORAGE_KEY) === JSON.stringify(pillarToolsState);
  } catch {}
  els.voiceStatus.textContent = persisted
    ? 'All saved data was reset in this browser.'
    : 'Reset in memory; browser storage could not be verified and saved data may return after reload.';
  renderAll();
});

els.btnExportLocal.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ ...memory.exportSnapshot(), pillarTools: pillarToolsState }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'b-wellness-coach-local-memory.json';
  a.click();
  URL.revokeObjectURL(url);
  els.voiceStatus.textContent = 'Exported local JSON snapshot on-device (nothing uploaded).';
});

// Microphone: per-session consent gate, default OFF, never persisted.
els.micConsent.checked = false;
els.btnMic.disabled = true;

els.micConsent.addEventListener('change', () => {
  const allowed = els.micConsent.checked;
  micController.setPerSessionConsent(allowed);
  els.btnMic.disabled = !allowed;
  if (!allowed) {
    resetMicButton();
    els.voiceStatus.textContent = 'Browser mic consent OFF · Typed input & prerecorded Fola remain available.';
  } else {
    els.voiceStatus.textContent =
      'Per-session mic consent ON (fictional demo speech only — audio may go to browser/provider speech service).';
  }
  updateOrb();
});

els.btnMic.addEventListener('click', toggleListening);

// Camera preview & one-shot local frame capture/discard (opt-in only; no OCR/upload/storage)
const cameraController = new CameraFrameController({
  mediaDevices: navigator.mediaDevices || null,
  isSecureContext: window.isSecureContext,
});
const camEls = {
  btnCapture: $('btn-camera-capture'),
  btnDiscard: $('btn-camera-discard'),
  frameBox: $('camera-frame-box'),
  frameCanvas: $('camera-capture-canvas'),
  frameMeta: $('camera-frame-meta'),
};

function clearCapturedFrameUI(statusNote = '') {
  cameraController.discardFrame(camEls.frameCanvas);
  if (camEls.frameBox) camEls.frameBox.hidden = true;
  if (camEls.btnDiscard) camEls.btnDiscard.hidden = true;
  if (statusNote && els.cameraStatusBadge && !cameraController.isActive) {
    els.cameraStatusBadge.textContent = statusNote;
    els.cameraStatusBadge.className = 'prov prov-unknown';
  }
}

function stopCameraTracks(statusText = 'Camera: Stopped (all tracks released)', { discard = false } = {}) {
  if (cameraStream) {
    cameraStream.getTracks().forEach((t) => t.stop());
    cameraStream = null;
  }
  cameraController.stop(discard ? 'tab-exit' : 'user-stop', { discard, canvasEl: camEls.frameCanvas });
  els.cameraPreview.srcObject = null;
  els.cameraPreview.hidden = true;
  els.cameraPlaceholder.hidden = false;
  els.btnCamera.setAttribute('aria-pressed', 'false');
  els.btnCamera.textContent = 'Start Camera';
  if (camEls.btnCapture) camEls.btnCapture.disabled = true;
  if (discard) {
    if (camEls.frameBox) camEls.frameBox.hidden = true;
    if (camEls.btnDiscard) camEls.btnDiscard.hidden = true;
  }
  if (els.cameraStatusBadge) {
    els.cameraStatusBadge.textContent = statusText;
    els.cameraStatusBadge.className = 'prov prov-unknown';
  }
}

window.addEventListener?.('pagehide', () => stopCameraTracks('Camera: Stopped (all tracks released)', { discard: true }));
document.addEventListener?.('visibilitychange', () => {
  if (document.hidden) {
    stopCameraTracks('Camera: Stopped when tab hidden (all tracks released)', { discard: true });
  }
});

els.btnCamera.addEventListener('click', async () => {
  if (cameraController.isActive) {
    stopCameraTracks('Camera: Stopped (all tracks released)');
    renderCapabilities();
    return;
  }
  const res = await cameraController.start({ userInitiated: true });
  if (!res.ok) {
    els.cameraPlaceholder.textContent = `${res.message} You can still test the text OCR safety guard below.`;
    if (els.cameraStatusBadge) {
      els.cameraStatusBadge.textContent = `Camera: ${res.code}`;
      els.cameraStatusBadge.className = 'prov prov-unavail';
    }
    renderCapabilities();
    return;
  }
  cameraStream = res.stream;
  els.cameraPreview.srcObject = cameraStream;
  els.cameraPreview.hidden = false;
  els.cameraPlaceholder.hidden = true;
  els.btnCamera.setAttribute('aria-pressed', 'true');
  els.btnCamera.textContent = 'Stop Camera';
  if (camEls.btnCapture) camEls.btnCapture.disabled = false;
  if (els.cameraStatusBadge) {
    els.cameraStatusBadge.textContent = 'Camera: ON (local preview only — no OCR or upload)';
    els.cameraStatusBadge.className = 'prov prov-ok';
  }
  renderCapabilities();
});

camEls.btnCapture?.addEventListener('click', () => {
  const res = cameraController.captureOneShotFrame(els.cameraPreview, camEls.frameCanvas);
  if (!res.ok) {
    if (els.cameraStatusBadge) {
      els.cameraStatusBadge.textContent = `Camera: ${res.message}`;
      els.cameraStatusBadge.className = 'prov prov-unavail';
    }
    if (res.code === 'CAPTURE_ERROR') {
      stopCameraTracks('Camera: Stopped after capture error (tracks released)', { discard: true });
    }
    return;
  }
  if (camEls.frameBox) camEls.frameBox.hidden = false;
  if (camEls.btnDiscard) camEls.btnDiscard.hidden = false;
  if (camEls.frameMeta) {
    camEls.frameMeta.textContent = `Captured ${res.meta.width}×${res.meta.height} local frame in volatile memory only (persisted: false, uploaded: false, OCR: not run).`;
  }
});

camEls.btnDiscard?.addEventListener('click', () => {
  clearCapturedFrameUI('Camera: Local frame discarded');
});

function discardMealPhotoRef() {
  const thumb = $('meal-photo-thumb');
  if (thumb) {
    try {
      const ctx = thumb.getContext?.('2d');
      ctx?.clearRect?.(0, 0, thumb.width || 0, thumb.height || 0);
      thumb.width = 0;
      thumb.height = 0;
    } catch { /* ignore */ }
  }
  const refBox = $('meal-photo-ref');
  if (refBox) refBox.hidden = true;
}

$('btn-meal-photo-discard')?.addEventListener('click', () => {
  discardMealPhotoRef();
  if (els.mealFeedback) els.mealFeedback.textContent = 'Reference photo discarded from memory.';
});

$('btn-camera-to-meal')?.addEventListener('click', () => {
  if (!cameraController.hasCapturedFrame || !camEls.frameCanvas) return;
  const thumb = $('meal-photo-thumb');
  const refBox = $('meal-photo-ref');
  if (thumb && camEls.frameCanvas.width > 0 && camEls.frameCanvas.height > 0) {
    const scale = Math.min(1, 220 / camEls.frameCanvas.width);
    thumb.width = Math.max(1, Math.round(camEls.frameCanvas.width * scale));
    thumb.height = Math.max(1, Math.round(camEls.frameCanvas.height * scale));
    thumb.getContext?.('2d')?.drawImage?.(camEls.frameCanvas, 0, 0, thumb.width, thumb.height);
    if (refBox) refBox.hidden = false;
  }
  stopCameraTracks('Camera: Stopped after handing reference frame to Meal Review', { discard: true });
  activateTab('pillars');
  if (els.mealFeedback) {
    els.mealFeedback.textContent = 'Volatile reference photo loaded above (not saved or recognized). Type foods and tap Review Meal.';
  }
  els.mealItemsInput?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  els.mealItemsInput?.focus?.();
});

// ---------- Yearly eye-test reminder (on this phone) ----------
$('eye-test-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('eye-test-month')?.value; // YYYY-MM
  const date = v ? { year: Number(v.slice(0, 4)), month: Number(v.slice(5, 7)) - 1 } : null;
  if (!date) return;
  memory.state.settings.lastEyeTest = date;
  memory._persist();
  renderAll();
});

// ---------- Eye Detective ----------
let blinkTimer = null;
let blinkAudio = null;

function renderEyeCard() {
  const { state } = memory;
  const trial = state.eyeTrial;
  const now = { lastEyeTest: state.settings.lastEyeTest };
  const st = trialStatus(trial);
  const r = trialResult(trial, now);
  const running = st.state === 'running';
  const compared = Boolean(r && r.verdict !== 'too-early');
  $('eye-sample').hidden = !trial?.isSample;
  $('eye-days').hidden = !trial;
  if (trial) {
    $('eye-days').innerHTML = trial.schedule.map((type, i) => `<i class="${type === 'blink' ? 'is-blink' : ''}${running && i === st.index ? ' is-today' : ''}">${trial.scores[i] ?? ''}</i>`).join('');
    $('eye-days').setAttribute('aria-label', `${TRIAL_DAYS} days, ${st.scored} with a score. Green days are blink days.`);
  }
  const finding = st.state === 'done' ? resultReply(r).replace(/^Sample data\. /, '') : '';
  const cut = compared ? finding.indexOf('. ') + 1 : finding.length;
  // The bars already show the averages, so the text under them skips that sentence.
  $('eye-more').textContent = finding.slice(cut).replace(/^\s*Your eyes averaged .*? tired\.\s*/, '');
  $('eye-now').textContent = st.state === 'none' ? '' : st.state === 'done' ? finding.slice(0, cut)
    : `Day ${st.day} of ${TRIAL_DAYS}: ${st.today === 'blink' ? `blink day, ${st.sessionsToday} of ${BLINK.perDay} sessions done` : 'skip day, no blink session'}.${st.todayScore === null ? ' Add your score this evening.' : ` Today's score: ${st.todayScore}.`}`;
  $('eye-result').hidden = !compared;
  if (compared) {
    for (const [k, v] of [['skip', r.skipMean], ['blink', r.blinkMean]]) {
      $(`eye-bar-${k}`).style.width = `${v * 10}%`;
      $(`eye-val-${k}`).textContent = v.toFixed(1);
    }
  }
  $('eye-score-form').hidden = !running;
  if (document.activeElement !== $('eye-screen')) $('eye-screen').value = trial?.screenHours ?? '';
  $('btn-eye-start').hidden = running || Boolean(trial?.isSample);
  $('btn-eye-start').textContent = st.state === 'done' ? 'Start a new 14 days' : 'Start my 14 days';
  $('btn-blink').hidden = !running || st.today !== 'blink' || Boolean(blinkTimer);
  $('btn-eye-stop').hidden = !trial || trial.isSample;
  $('eye-store').hidden = !r?.suggestEyeTest;
  const summary = optometristSummary(trial, now);
  $('eye-summary').hidden = !summary;
  $('eye-summary-text').textContent = summary || '';

  const due = familyDue(state.family);
  $('family-next').textContent = state.family.length ? familyReply(state.family) : "Who at home is due for an eye test? Add them, and you'll see who to call next.";
  $('btn-family-asked').hidden = !due.length;
  $('family-list').innerHTML = state.family.map((p, i) => `<li>${escapeHtml(familyLine(p))}${p.askedOn ? `. You asked on ${escapeHtml(p.askedOn)}` : ''} <button class="btn-link" type="button" data-family-remove="${i}" aria-label="Remove ${escapeHtml(p.name)}">Remove</button></li>`).join('');
}

function saveEyeState() { memory._persist(); renderAll(); }

// Two soft tones say "close" and "open", so the session works with eyes shut.
function blinkTone(freq) {
  if (!blinkAudio || !memory.state.settings.voiceOutputEnabled) return;
  try {
    const t = blinkAudio.currentTime;
    const osc = blinkAudio.createOscillator();
    const gain = blinkAudio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.15, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(blinkAudio.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  } catch {}
}

function stopBlinkSession() {
  if (blinkTimer) clearInterval(blinkTimer);
  blinkTimer = null;
  if ($('blink-runner')) $('blink-runner').hidden = true;
}

function startBlinkSession() {
  if (blinkTimer) return;
  speech.stopAll();
  try { blinkAudio = blinkAudio || new (window.AudioContext || window.webkitAudioContext)(); blinkAudio.resume?.(); } catch {}
  if (memory.state.settings.voiceOutputEnabled) speakLocalFallback('Sit comfortably. On the low tone, close and gently squeeze. On the high tone, open.', 'en');
  const t0 = Date.now() + BLINK.leadInSec * 1000;
  let last = '';
  const tick = () => {
    const s = (Date.now() - t0) / 1000;
    if (s >= blinkSeconds) return finishBlinkSession();
    const part = s % BLINK.cycleSec;
    const phase = s < 0 ? 'ready' : part < 1 ? 'close' : part < 2 ? 'squeeze' : 'open';
    if (phase !== last) {
      if (phase === 'close') blinkTone(330);
      if (phase === 'open') blinkTone(660);
      last = phase;
      $('blink-phase').textContent = { ready: 'Get ready', close: 'Close', squeeze: 'Gently squeeze', open: 'Open' }[phase];
      $('blink-eye').className = `blink-eye is-${phase}`;
    }
    $('blink-count').textContent = s < 0 ? `Starting in ${Math.ceil(-s)}` : `Blink ${Math.floor(s / BLINK.cycleSec) + 1} of ${BLINK.cycles}. The app times this and can't see your eyes.`;
  };
  blinkTimer = setInterval(tick, 100);
  $('blink-runner').hidden = false;
  tick();
  renderEyeCard();
  $('blink-runner').scrollIntoView?.({ block: 'center' });
}

function finishBlinkSession() {
  stopBlinkSession();
  const n = memory.state.eyeTrial?.isSample ? 0 : saveBlinkSession(memory.state.eyeTrial);
  memory.addEntry({ pillar: 'environment', summary: `Guided blink session timed: ${BLINK.cycles} blinks (not checked by the app)`, value: blinkSeconds, unit: 'sec', provenance: PROVENANCE.APP_TIMER, localOnly: true });
  renderAll();
  if (memory.state.settings.voiceOutputEnabled) speakLocalFallback(n ? `Done. That's session ${n} today.` : 'Done.', 'en');
}

$('btn-blink').addEventListener('click', () => startBlinkSession());
$('btn-blink-stop').addEventListener('click', () => { stopBlinkSession(); speech.stopAll(); renderEyeCard(); });
$('btn-eye-start').addEventListener('click', () => { memory.state.eyeTrial = createTrial(); saveEyeState(); });
$('btn-eye-stop').addEventListener('click', () => {
  if (!window.confirm('Stop this eye test and delete its scores?')) return;
  stopBlinkSession();
  memory.state.eyeTrial = null;
  saveEyeState();
});
$('eye-score').addEventListener('input', () => { $('eye-score-out').textContent = $('eye-score').value; });
$('eye-score-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (saveScore(memory.state.eyeTrial, Number($('eye-score').value))) saveEyeState();
});
$('eye-screen').addEventListener('change', () => {
  const v = $('eye-screen').value;
  const n = Number(v);
  if (!memory.state.eyeTrial || memory.state.eyeTrial.isSample) return;
  memory.state.eyeTrial.screenHours = v === '' || !(n >= 0 && n <= 24) ? null : n;
  memory._persist();
});
document.querySelectorAll('[data-eye-sample]').forEach((b) => b.addEventListener('click', () => {
  const { state } = memory;
  stopBlinkSession();
  if (state.eyeTrial && !state.eyeTrial.isSample) state.realEyeTrial = state.eyeTrial; // keep the user's own test
  state.eyeTrial = createSampleTrial(b.dataset.eyeSample);
  saveEyeState();
  $('eye-card').scrollIntoView?.({ block: 'start' });
  speakIfAvailable(resultReply(trialResult(state.eyeTrial)), 'en');
}));
$('btn-eye-sample-clear').addEventListener('click', () => {
  memory.state.eyeTrial = memory.state.realEyeTrial;
  memory.state.realEyeTrial = null;
  saveEyeState();
});
$('btn-eye-share').addEventListener('click', async () => {
  const text = $('eye-summary-text').textContent;
  const status = $('eye-share-status');
  try {
    if (navigator.share) { await navigator.share({ title: 'Eye comfort summary', text }); status.textContent = 'Shared where you chose.'; }
    else { await navigator.clipboard.writeText(text); status.textContent = 'Copied. Paste it wherever you like.'; }
  } catch (err) {
    status.textContent = err?.name === 'AbortError' ? 'Not shared.' : "Couldn't share it here. Show this screen instead.";
  }
});
$('family-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('family-name').value.trim();
  const v = $('family-month').value;
  if (!name) return;
  saveFamilyTest(memory.state.family, name, v ? { year: Number(v.slice(0, 4)), month: Number(v.slice(5, 7)) - 1 } : null);
  e.target.reset();
  saveEyeState();
});
$('family-list').addEventListener('click', (e) => {
  const i = e.target.closest?.('[data-family-remove]')?.dataset.familyRemove;
  if (i === undefined) return;
  memory.state.family.splice(Number(i), 1);
  saveEyeState();
});
$('btn-family-asked').addEventListener('click', () => {
  const due = familyDue(memory.state.family)[0];
  const person = memory.state.family.find((p) => p.name === due?.name);
  if (!person) return;
  person.askedOn = dayKey(new Date());
  memory.addEntry({ pillar: 'belonging', summary: `Called ${person.name} and asked about an eye test`, value: 1, unit: 'call', provenance: PROVENANCE.USER_ENTERED, localOnly: true });
  renderAll();
});

// ---------- Read text in a photo (on this phone) ----------

async function readPhoto(source) {
  const out = $('photo-read-result');
  if (out) out.textContent = 'Reading the photo on this phone… The first time can take a few seconds.';
  try {
    const { text, confidence, ms } = await readTextInPhoto(source);
    const res = agent.handleCameraText(text, { isOnline: isEffectivelyOnline() });
    if (out) out.textContent = `${res.reply} (${(ms / 1000).toFixed(1)}s, ${confidence}% sure, nothing uploaded)`;
    renderAll();
    speakIfAvailable(res.reply, res.lang);
  } catch {
    if (out) out.textContent = 'The photo reader could not load. Open this tab once while online, then it works offline.';
  }
}
$('btn-read-photo')?.addEventListener('click', () => {
  if (cameraController.hasCapturedFrame && camEls.frameCanvas) readPhoto(camEls.frameCanvas);
});
$('photo-file-input')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) readPhoto(file);
});

// Save the voice pack and photo reader for offline use, once, after the app is up.
async function saveOfflineExtras() {
  if (!navigator.serviceWorker?.controller || navigator.connection?.saveData || typeof caches === 'undefined') return;
  await voicePack.load();
  for (const f of [...voicePack.files, ...OCR_FILES]) {
    if (!(await caches.match(f))) await fetch(f).catch(() => {});
  }
  if ($('offline-ready')) $('offline-ready').textContent = `Ready offline: photo reader and ${voicePack.size} ${voicePack.manifest?.provider || 'recorded'} voice lines`;
}
window.addEventListener?.('load', () => setTimeout(() => saveOfflineExtras().catch(() => {}), 4000));
// iPhone allows later audio only after one sound starts from a tap.
document.addEventListener?.('pointerdown', () => { speech.unlock(); voicePack.load(); }, { once: true });

// ---------- 3D Stretch Guide, NL Refinement & Shortlist ----------

const initialPrefs = parseRoutinePreferences('');
const initialShortlist = shortlistRoutines(initialPrefs);
let stretchState = {
  prefs: initialPrefs,
  shortlist: initialShortlist,
  routine: initialShortlist[0] || STRETCH_ROUTINES[0],
  stepIdx: 0,
  playing: false,
  phase: 0,
  yaw: 0.4,
  pitch: 0.12,
  rafId: null,
};

function renderStretchUI() {
  if (!els.stretchShortlist) return;
  const { prefs, shortlist, routine, stepIdx } = stretchState;

  // Interpreted preferences chips
  const prefEntries = [
    prefs.area && `area: ${prefs.area}`,
    prefs.posture && `posture: ${prefs.posture}`,
    prefs.intensity && `intensity: ${prefs.intensity}`,
    prefs.maxDurationMin !== null && `<= ${prefs.maxDurationMin} min`,
    prefs.excludeFloor && 'no floor',
  ].filter(Boolean);

  els.stretchPrefsChips.innerHTML = prefEntries.length
    ? prefEntries.map((p) => `<span class="prov prov-camera">${escapeHtml(p)}</span>`).join('')
    : '<span class="micro-status">No active filters — showing all local routines.</span>';

  // Shortlist buttons
  els.stretchShortlist.innerHTML = '';
  if (shortlist.length === 0) {
    els.stretchShortlist.innerHTML = '<div class="micro-status">No routines match all filters. Try clearing a constraint.</div>';
  } else {
    for (const r of shortlist) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stretch-item${r.id === routine.id ? ' is-selected' : ''}`;
      btn.innerHTML = `<div><strong>${escapeHtml(r.title)}</strong><div class="micro-status">${escapeHtml((r.matchReasons || [r.summary]).join(' · '))}</div></div><span class="prov prov-ok">${r.durationMin}m</span>`;
      btn.addEventListener('click', () => {
        stretchState.routine = r;
        stretchState.stepIdx = 0;
        stretchState.phase = 0;
        renderStretchUI();
      });
      els.stretchShortlist.appendChild(btn);
    }
  }

  // Comparison table
  els.stretchCompareBody.innerHTML = shortlist
    .map(
      (r) =>
        `<tr><td>${escapeHtml(r.title)}</td><td>${escapeHtml(r.area)}</td><td>${escapeHtml(r.posture)}</td><td>${escapeHtml(r.intensity)}</td><td>${r.durationMin}m</td></tr>`
    )
    .join('');

  // Active step
  const step = routine.steps[stepIdx] || routine.steps[0];
  els.stretchActiveTitle.textContent = routine.title;
  els.stretchStepTitle.textContent = `Step ${stepIdx + 1}/${routine.steps.length}: ${step.title} (${step.durationSec}s)`;
  els.stretchStepCue.textContent = step.cue;
  els.btnStretchPlay.textContent = stretchState.playing ? '⏸ Pause' : '▶ Play';

  if (!els.stretchFallbackToggle.checked) {
    renderStretchFigure3D(els.stretchCanvas, {
      pose: step.pose,
      phase: stretchState.phase,
      yaw: stretchState.yaw,
      pitch: stretchState.pitch,
    });
  }
}

function tickStretchAnim() {
  if (!stretchState.playing) return;
  stretchState.phase = (stretchState.phase + 0.015) % 1;
  const step = stretchState.routine.steps[stretchState.stepIdx] || stretchState.routine.steps[0];
  if (!els.stretchFallbackToggle.checked) {
    renderStretchFigure3D(els.stretchCanvas, {
      pose: step.pose,
      phase: stretchState.phase,
      yaw: stretchState.yaw,
      pitch: stretchState.pitch,
    });
  }
  stretchState.rafId = requestAnimationFrame(tickStretchAnim);
}

if (els.btnOpenStretchGuide) {
  els.btnOpenStretchGuide.addEventListener('click', () => {
    activateTab('pillars');
    $('stretch-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

for (const [btnId, sectionId] of [
  ['btn-open-nutrition', 'nutrition-section'],
  ['btn-open-destress', 'destress-section'],
  ['btn-open-env', 'env-section'],
  ['btn-open-community', 'community-section'],
]) {
  const btn = $(btnId);
  if (btn) {
    btn.addEventListener('click', () => {
      activateTab('pillars');
      $(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}

if (els.stretchRefineForm) {
  els.stretchRefineForm.addEventListener('submit', (e) => {
    e.preventDefault();
    stretchState.prefs = parseRoutinePreferences(els.stretchQueryInput.value);
    stretchState.shortlist = shortlistRoutines(stretchState.prefs);
    if (stretchState.shortlist.length > 0) {
      stretchState.routine = stretchState.shortlist[0];
      stretchState.stepIdx = 0;
    }
    renderStretchUI();
  });

  els.stretchFallbackToggle.addEventListener('change', () => {
    els.stretch3dStage.hidden = els.stretchFallbackToggle.checked;
    if (!els.stretchFallbackToggle.checked) renderStretchUI();
  });

  els.btn3dRotLeft.addEventListener('click', () => { stretchState.yaw -= 0.35; renderStretchUI(); });
  els.btn3dRotRight.addEventListener('click', () => { stretchState.yaw += 0.35; renderStretchUI(); });
  els.btn3dReset.addEventListener('click', () => { stretchState.yaw = 0.4; stretchState.pitch = 0.12; renderStretchUI(); });

  // Pointer drag rotation on 3D canvas
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  els.stretchCanvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('pointerup', () => { dragging = false; });
  els.stretchCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    stretchState.yaw += (e.clientX - lastX) * 0.015;
    stretchState.pitch = Math.max(-0.7, Math.min(0.7, stretchState.pitch + (e.clientY - lastY) * 0.01));
    lastX = e.clientX;
    lastY = e.clientY;
    renderStretchUI();
  });

  els.btnStretchPrev.addEventListener('click', () => {
    const len = stretchState.routine.steps.length;
    stretchState.stepIdx = (stretchState.stepIdx - 1 + len) % len;
    stretchState.phase = 0;
    renderStretchUI();
  });
  els.btnStretchNext.addEventListener('click', () => {
    const len = stretchState.routine.steps.length;
    stretchState.stepIdx = (stretchState.stepIdx + 1) % len;
    stretchState.phase = 0;
    renderStretchUI();
    speakIfAvailable(stretchState.routine.steps[stretchState.stepIdx].cue, 'en');
  });
  els.btnStretchPlay.addEventListener('click', () => {
    stretchState.playing = !stretchState.playing;
    if (stretchState.playing) {
      speakIfAvailable(stretchState.routine.steps[stretchState.stepIdx].cue, 'en');
      tickStretchAnim();
    } else if (stretchState.rafId) {
      cancelAnimationFrame(stretchState.rafId);
      stretchState.rafId = null;
    }
    renderStretchUI();
  });
  els.btnStretchLog.addEventListener('click', () => {
    const r = stretchState.routine;
    memory.addEntry({
      pillar: 'exercise',
      summary: `Stretch guide: ${r.title} (${r.durationMin} min)`,
      value: r.durationMin,
      unit: 'min',
      provenance: 'user-entered',
      isOnline: isEffectivelyOnline(),
    });
    els.voiceStatus.textContent = `Logged "${r.title}" under Exercise (user-entered).`;
    renderAll();
  });
  renderStretchUI();
}

// ---------- Nutrition Tracking ----------

function renderNutrition() {
  if (!els.nutritionSummaryGrid) return;
  const sum = computeNutritionSummary(memory.state.nutritionLogs, memory.state.nutritionTargets);
  els.nutritionSummaryGrid.innerHTML = NUTRIENT_FIELDS.map(({ key, label, unit }) => {
    const total = sum.totals[key];
    const target = sum.targets[key];
    const valText = total === null ? 'Not entered' : `${total} ${unit}`;
    const targetText = target === null ? 'Target: unset' : `Target: ${target} ${unit}`;
    return `<div class="metric-box"><div class="metric-label">${escapeHtml(label)}</div><div class="metric-val">${escapeHtml(valText)}</div><div class="micro-status">${escapeHtml(targetText)}</div></div>`;
  }).join('');
}

if (els.nutritionForm) {
  els.nutritionForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const payload = {
      proteinG: parseOptionalNumber(els.nutrProtein.value),
      vitaminsCount: parseOptionalNumber(els.nutrVitamins.value),
      mineralsCount: parseOptionalNumber(els.nutrMinerals.value),
      omega3Mg: parseOptionalNumber(els.nutrOmega3.value),
    };
    if (Object.values(payload).every((v) => v === null)) {
      els.nutritionFeedback.textContent = 'Enter at least one nutrient value — blank fields stay "Not entered", not 0.';
      return;
    }
    memory.addNutritionLog(payload);
    els.nutrProtein.value = '';
    els.nutrVitamins.value = '';
    els.nutrMinerals.value = '';
    els.nutrOmega3.value = '';
    els.nutritionFeedback.textContent = 'Saved nutrient log locally (user-entered). Incomplete logs never determine diet adequacy.';
    renderAll();
  });

  els.btnSaveNutrTargets.addEventListener('click', () => {
    memory.setNutritionTargets({
      proteinG: parseOptionalNumber(els.nutrProtein.value),
      vitaminsCount: parseOptionalNumber(els.nutrVitamins.value),
      mineralsCount: parseOptionalNumber(els.nutrMinerals.value),
      omega3Mg: parseOptionalNumber(els.nutrOmega3.value),
    });
    els.nutritionFeedback.textContent = 'Updated optional user-entered daily targets.';
    renderNutrition();
  });
}

// ---------- Selectable De-Stress Options ----------

let selectedDestress = null;

if (els.destressOptions) {
  for (const opt of DESTRESS_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = `${opt.icon} ${opt.label}`;
    btn.addEventListener('click', () => {
      selectedDestress = opt;
      els.destressCue.textContent = `${opt.label}: ${opt.cue}`;
      els.btnDestressLog.disabled = false;
      speakIfAvailable(opt.cue, 'en');
    });
    els.destressOptions.appendChild(btn);
  }

  els.btnDestressLog.addEventListener('click', () => {
    if (!selectedDestress) return;
    memory.addEntry({
      pillar: selectedDestress.pillar,
      summary: `De-stress: ${selectedDestress.label} (${selectedDestress.defaultMinutes} min)`,
      value: selectedDestress.defaultMinutes,
      unit: 'min',
      provenance: 'user-entered',
      isOnline: isEffectivelyOnline(),
    });
    els.destressCue.textContent = `Logged "${selectedDestress.label}" locally (provenance: user-entered).`;
    renderAll();
  });
}

// ---------- Environment: Air & Water ----------

function renderEnvironment() {
  if (!els.envStatusRow) return;
  const logs = memory.state.environmentLogs || [];
  const latestAir = logs.find((l) => l.kind === 'air');
  const latestWater = logs.find((l) => l.kind === 'water');
  els.envStatusRow.innerHTML = `
    <div class="metric-box"><div class="metric-label">Air Quality</div><div class="metric-val">${latestAir ? escapeHtml(latestAir.reading) : 'Unknown'}</div><div class="micro-status">${latestAir ? `${escapeHtml(latestAir.sourceName)} (${escapeHtml(latestAir.observedDate)})` : 'Glasses cannot measure air'}</div></div>
    <div class="metric-box"><div class="metric-label">Drinking Water</div><div class="metric-val">${latestWater ? escapeHtml(latestWater.reading) : 'Unknown'}</div><div class="micro-status">${latestWater ? `${escapeHtml(latestWater.sourceName)} (${escapeHtml(latestWater.observedDate)})` : 'Glasses cannot measure water'}</div></div>
  `;
}

if (els.envForm) {
  els.envForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = buildEnvironmentEntry({
      kind: els.envKind.value,
      reading: els.envReading.value,
      sourceName: els.envSource.value,
      observedDate: els.envDate.value,
    });
    if (!res.ok) {
      els.envFeedback.textContent = res.error;
      return;
    }
    memory.addEnvironmentLog(res.entry);
    els.envReading.value = '';
    els.envSource.value = '';
    els.envFeedback.textContent = `${res.entry.disclaimer}`;
    renderEnvironment();
  });
}

// ---------- Community / Belongingness (Wellness Atlas Placeholder) ----------

function renderCommunity() {
  if (!els.communityList) return;
  const notes = memory.state.communityNotes || [];
  els.communityList.innerHTML = notes.length
    ? notes.map((n) => `<li class="memory-item"><div>${escapeHtml(n.text)}<div class="micro-status">local-only · placeholder area</div></div></li>`).join('')
    : '<li class="micro-status">No local connection notes saved yet.</li>';
}

if (els.communityForm) {
  els.communityForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = els.communityInput.value.trim();
    if (!val) return;
    memory.addCommunityNote(val);
    els.communityInput.value = '';
    renderAll();
  });
}

// Chrome populates voices asynchronously; re-check so we don't wrongly fall back to text-only.
if ('speechSynthesis' in window) {
  const onVoices = () => {
    updateVoiceChip();
    renderCapabilities();
  };
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', onVoices);
  } else {
    window.speechSynthesis.onvoiceschanged = onVoices;
  }
  window.speechSynthesis.getVoices();
}

// Service Worker for offline shell caching (trusted secure contexts only)
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      if (typeof reg?.update === 'function') reg.update().catch(() => {});
    })
    .catch(() => {});
}

// ---------- B Glasses 6-Pillar Audio Ritual Studio ----------
const ritualEls = {
  rhythmBadge: $('ritual-rhythm-badge'),
  recTitle: $('ritual-rec-title'),
  recReason: $('ritual-rec-reason'),
  btnRecStart: $('btn-ritual-rec-start'),
  btnTempleSingle: $('btn-temple-single'),
  btnTempleDouble: $('btn-temple-double'),
  btnTempleHold: $('btn-temple-hold'),
  runner: $('ritual-runner'),
  ring: $('ritual-ring'),
  count: $('ritual-count'),
  activeTitle: $('ritual-active-title'),
  phaseLabel: $('ritual-phase-label'),
  phaseCue: $('ritual-phase-cue'),
  boundary: $('ritual-boundary'),
  btnComplete: $('btn-ritual-complete'),
  btnCancel: $('btn-ritual-cancel'),
  grid: $('glasses-ritual-grid'),
  autopilotToggle: $('autopilot-nudge-toggle'),
  status: $('ritual-status'),
};

let activeRitualId = null;
let activeRitualTimer = null;
let activeRitualElapsed = 0;
let lastSpokenPhaseSec = -1;
let recommendedRitualId = 'environment';
let autopilotTimer = null;

function stopRitualTimerOnly() {
  if (activeRitualTimer) {
    clearInterval(activeRitualTimer);
    activeRitualTimer = null;
  }
  activeRitualId = null;
  activeRitualElapsed = 0;
  lastSpokenPhaseSec = -1;
  if (ritualEls.runner) ritualEls.runner.hidden = true;
}

function updateRitualRunnerUI(ritual, elapsedSec) {
  const phase = getRitualPhaseAtSecond(ritual.id, elapsedSec);
  if (!phase) return;
  if (ritualEls.count) ritualEls.count.textContent = String(phase.remainingSec);
  if (ritualEls.ring) ritualEls.ring.style.setProperty('--p', String(phase.progress));
  if (ritualEls.activeTitle) ritualEls.activeTitle.textContent = `${ritual.icon} ${ritual.name} · ${ritual.tagline}`;
  if (ritualEls.phaseLabel) ritualEls.phaseLabel.textContent = phase.label;
  if (ritualEls.phaseCue) ritualEls.phaseCue.textContent = phase.cue;
  if (ritualEls.boundary) ritualEls.boundary.textContent = `${ritual.hardwareBoundary} (provenance: ${ritual.provenance})`;

  if (phase.atSec !== lastSpokenPhaseSec && memory.state.settings.voiceOutputEnabled) {
    lastSpokenPhaseSec = phase.atSec;
    if (ritual.id === 'environment' && elapsedSec === 0 && els.folaIntro?.checked) {
      const clip = els.eyeBreakClipSelect?.value === 'aditi'
        ? { url: ADITI_URL, label: ADITI_LABEL }
        : { url: FOLA_URL, label: FOLA_LABEL };
      speech.playAudioUrl(clip.url, clip.label);
    } else {
      speakLocalFallback(phase.cue, 'en');
    }
  }
}

function startGlassesRitual(ritualId) {
  const ritual = getRitualById(ritualId);
  if (!ritual || !ritualEls.runner) return;
  stopRitualTimerOnly();
  speech.stopAll();
  activeRitualId = ritual.id;
  activeRitualElapsed = 0;
  lastSpokenPhaseSec = -1;
  ritualEls.runner.hidden = false;
  updateRitualRunnerUI(ritual, 0);
  if (ritualEls.status) {
    ritualEls.status.textContent = `Running ${ritual.name} ritual (${ritual.durationSec}s) — local timer only.`;
  }
  activeRitualTimer = setInterval(() => {
    activeRitualElapsed += 1;
    if (activeRitualElapsed >= ritual.durationSec) {
      completeGlassesRitual();
      return;
    }
    updateRitualRunnerUI(ritual, activeRitualElapsed);
  }, 1000);
  ritualEls.btnCancel?.focus();
}

function cancelGlassesRitual() {
  if (!activeRitualId) return;
  stopRitualTimerOnly();
  speech.stopAll();
  if (ritualEls.status) {
    ritualEls.status.textContent = 'Ritual cancelled — nothing logged.';
  }
}

function completeGlassesRitual() {
  const id = activeRitualId;
  if (!id) return;
  const ritual = getRitualById(id);
  const elapsedSec = activeRitualElapsed;
  const entry = buildRitualCompletionEntry(id, { elapsedSec });
  if (!entry) {
    stopRitualTimerOnly();
    speech.stopAll();
    if (ritualEls.status && ritual) {
      ritualEls.status.textContent = `Stopped after ${elapsedSec} of ${ritual.durationSec} seconds. That is under half, so nothing was logged.`;
    }
    return;
  }
  stopRitualTimerOnly();
  if (entry) {
    memory.addEntry({
      pillar: entry.pillar,
      summary: entry.summary,
      value: entry.value,
      unit: entry.unit,
      provenance: entry.provenance,
      localOnly: true,
    });
    costLog.record({
      route: 'on-device',
      connectivity: isEffectivelyOnline() ? 'online' : 'offline',
      language: currentLang(),
      latencyMs: 0,
      reason: `ritual_completed_local:${id}`,
    });
  }
  renderAll();
  if (ritualEls.status && ritual) {
    ritualEls.status.textContent = `Logged ${ritual.name} ritual locally (${ritual.provenance}, $0.00).`;
  }
  if (ritual && memory.state.settings.voiceOutputEnabled) {
    speakLocalFallback(`${ritual.name} ritual complete. Logged locally.`, 'en');
  }
}

function renderGlassesRitualDeck() {
  if (!ritualEls.grid) return;
  const snapshot = memory.getTodaySnapshot();
  const hour = new Date().getHours();
  const rec = recommendGlassesRitual({ snapshot, hour });
  recommendedRitualId = rec.ritual.id;

  if (ritualEls.rhythmBadge) {
    ritualEls.rhythmBadge.textContent = `${rec.recordedCount}/${rec.total} pillars logged today`;
  }
  if (ritualEls.recTitle) {
    ritualEls.recTitle.textContent = `${rec.ritual.icon} ${rec.ritual.name} · ${rec.ritual.tagline} (${rec.ritual.durationSec}s)`;
  }
  if (ritualEls.recReason) {
    ritualEls.recReason.textContent = rec.reason;
  }

  ritualEls.grid.innerHTML = '';
  const RITUAL_ART = {
    environment: '<svg viewBox="0 0 220 68" aria-hidden="true"><defs><linearGradient id="g-env" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="100%" stop-color="#ccfbf1"/></linearGradient></defs><rect width="220" height="68" fill="url(#g-env)"/><path d="M0 52 Q60 32 124 46 T220 38 L220 68 L0 68 Z" fill="#14b8a6" opacity="0.28"/><circle cx="178" cy="22" r="10" fill="#fb923c" opacity="0.65"/><rect x="24" y="20" width="38" height="24" rx="9" fill="#ffffff" fill-opacity="0.6" stroke="#0b1930" stroke-width="2.4"/><rect x="72" y="20" width="38" height="24" rx="9" fill="#ffffff" fill-opacity="0.6" stroke="#0b1930" stroke-width="2.4"/><path d="M62 31 Q67 27 72 31" stroke="#0b1930" stroke-width="2.4" fill="none"/></svg>',
    stress: '<svg viewBox="0 0 220 68" aria-hidden="true"><defs><linearGradient id="g-str" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#eef2ff"/><stop offset="100%" stop-color="#e0f2fe"/></linearGradient></defs><rect width="220" height="68" fill="url(#g-str)"/><circle cx="110" cy="34" r="27" fill="none" stroke="#6366f1" stroke-width="1.6" opacity="0.32"/><circle cx="110" cy="34" r="18" fill="none" stroke="#0d9488" stroke-width="2" opacity="0.58"/><circle cx="110" cy="34" r="8.5" fill="#0d9488" opacity="0.72"/></svg>',
    exercise: '<svg viewBox="0 0 220 68" aria-hidden="true"><defs><linearGradient id="g-ex" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff7ed"/><stop offset="100%" stop-color="#ffedd5"/></linearGradient></defs><rect width="220" height="68" fill="url(#g-ex)"/><path d="M18 52 Q68 18 118 38 T204 16" fill="none" stroke="#ea580c" stroke-width="2.8" stroke-linecap="round"/><path d="M18 60 Q72 30 124 46 T204 28" fill="none" stroke="#f97316" stroke-width="1.6" opacity="0.48"/><circle cx="204" cy="16" r="5" fill="#ea580c"/></svg>',
    food: '<svg viewBox="0 0 220 68" aria-hidden="true"><defs><linearGradient id="g-food" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ecfdf5"/><stop offset="100%" stop-color="#d1fae5"/></linearGradient></defs><rect width="220" height="68" fill="url(#g-food)"/><path d="M36 52 Q64 16 102 22 Q94 52 54 54 Z" fill="#10b981" opacity="0.36"/><path d="M38 52 Q68 34 94 24" stroke="#047857" stroke-width="2" fill="none"/><path d="M132 42 A28 20 0 0 0 188 42 Z" fill="#059669" opacity="0.22" stroke="#047857" stroke-width="1.8"/></svg>',
    belonging: '<svg viewBox="0 0 220 68" aria-hidden="true"><defs><linearGradient id="g-bel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdf2f8"/><stop offset="100%" stop-color="#fef3c7"/></linearGradient></defs><rect width="220" height="68" fill="url(#g-bel)"/><circle cx="94" cy="34" r="18" fill="#ec4899" opacity="0.18" stroke="#db2777" stroke-width="2"/><circle cx="126" cy="34" r="18" fill="#f59e0b" opacity="0.2" stroke="#d97706" stroke-width="2"/></svg>',
    sleep: '<svg viewBox="0 0 220 68" aria-hidden="true"><defs><linearGradient id="g-slp" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0e7ff"/><stop offset="100%" stop-color="#dbeafe"/></linearGradient></defs><rect width="220" height="68" fill="url(#g-slp)"/><path d="M148 15 A16 16 0 1 0 166 41 A12 12 0 1 1 148 15 Z" fill="#1e3a8a" opacity="0.82"/><circle cx="54" cy="22" r="2.2" fill="#4f46e5" opacity="0.65"/><circle cx="88" cy="40" r="1.8" fill="#0d9488" opacity="0.65"/><circle cx="112" cy="18" r="2" fill="#d97706" opacity="0.7"/></svg>',
  };
  for (const ritual of SIX_PILLAR_RITUALS) {
    const recorded = isPillarRecorded(ritual.id, snapshot);
    const isRec = ritual.id === recommendedRitualId;
    const card = document.createElement('article');
    card.className = `ritual-card${isRec ? ' is-recommended' : ''}${recorded ? ' is-recorded' : ''}`;
    card.setAttribute('role', 'listitem');
    card.innerHTML = `
      <div class="ritual-art">${RITUAL_ART[ritual.id] || ''}</div>
      <div class="ritual-card-body">
        <div class="ritual-card-head">
          <span class="ritual-card-title">${ritual.icon} ${ritual.name}</span>
          <span class="ritual-status-dot ${recorded ? 'is-on' : 'is-off'}">${recorded ? 'Logged today' : 'Not logged today'}</span>
        </div>
        <div class="ritual-tagline">${ritual.tagline} · ${ritual.durationSec}s</div>
        <div class="ritual-angle">${ritual.glassesAngle}</div>
      </div>
      <div class="ritual-card-actions">
        <button class="btn ${isRec ? 'btn-primary' : 'btn-subtle'} btn-sm" type="button" data-start-ritual="${ritual.id}">▶ Start</button>
        <button class="btn-link" type="button" data-open-pillar-target="${ritual.focusSelector}" data-open-pillar-id="${ritual.id}">Open details</button>
      </div>
    `;
    ritualEls.grid.appendChild(card);
  }
}

function runTempleGesture(gesture) {
  const res = handleTempleGesture(gesture, {
    snapshot: memory.getTodaySnapshot(),
    hour: new Date().getHours(),
  });
  if (ritualEls.status) ritualEls.status.textContent = res.announcement;
  if (res.action === 'start-ritual' && res.ritualId) {
    startGlassesRitual(res.ritualId);
  } else if (res.action === 'start-eye-break') {
    startEyeBreak();
  } else if (res.action === 'speak-brief') {
    if (speech.isSpeaking) {
      speech.stopAll();
      if (ritualEls.status) ritualEls.status.textContent = 'Temple long-press stand-in: stopped audio.';
    } else if (els.hudBrief?.textContent) {
      speakIfAvailable(els.hudBrief.textContent, currentLang());
    }
  }
}

ritualEls.btnRecStart?.addEventListener('click', () => startGlassesRitual(recommendedRitualId));
$('btn-editorial-start')?.addEventListener('click', () => {
  startGlassesRitual(recommendedRitualId);
  ritualEls.runner?.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('btn-editorial-pillars')?.addEventListener('click', () => {
  activateTab('pillars');
  $('panel-pillars')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
ritualEls.btnTempleSingle?.addEventListener('click', () => runTempleGesture('single-tap'));
ritualEls.btnTempleDouble?.addEventListener('click', () => runTempleGesture('double-tap'));
ritualEls.btnTempleHold?.addEventListener('click', () => runTempleGesture('long-press'));
ritualEls.btnCancel?.addEventListener('click', cancelGlassesRitual);
ritualEls.btnComplete?.addEventListener('click', completeGlassesRitual);

ritualEls.grid?.addEventListener('click', (e) => {
  const startBtn = e.target.closest('[data-start-ritual]');
  if (startBtn) {
    startGlassesRitual(startBtn.dataset.startRitual);
    return;
  }
  const openBtn = e.target.closest('[data-open-pillar-target]');
  if (openBtn) {
    activateTab('pillars');
    const target = document.querySelector(openBtn.dataset.openPillarTarget);
    if (openBtn.dataset.openPillarId === 'sleep' && target && target.tagName === 'SELECT') {
      target.value = 'sleep';
      target.dispatchEvent(new Event('change'));
    }
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target?.focus?.();
  }
});

ritualEls.autopilotToggle?.addEventListener('change', () => {
  if (autopilotTimer) {
    clearInterval(autopilotTimer);
    autopilotTimer = null;
  }
  if (ritualEls.autopilotToggle.checked) {
    if (ritualEls.status) {
      ritualEls.status.textContent = 'Local 20-min nudge ON (active browser tab only; $0.00; zero background tracking).';
    }
    autopilotTimer = setInterval(() => {
      const rec = recommendGlassesRitual({ snapshot: memory.getTodaySnapshot(), hour: new Date().getHours() });
      if (ritualEls.status) {
        ritualEls.status.textContent = `Local 20-min nudge: try ${rec.ritual.name} — ${rec.ritual.tagline}.`;
      }
    }, 20 * 60 * 1000);
  } else if (ritualEls.status) {
    ritualEls.status.textContent = 'Local 20-min nudge OFF.';
  }
});

// ---------- 6-Pillar Power Tools (GitHub & Authoritative-Source Inspired) ----------
const PILLAR_TOOLS_STORAGE_KEY = 'b_wellness_pillar_tools_v1';
function emptyPillarToolsState() {
  return { macroLabels: [], workouts: [], sleepWindows: [], sleepSchedules: [], hydrationGlasses: 0, recentMeals: [], supplements: [] };
}
function loadPillarToolsState() {
  try {
    const raw = window.localStorage.getItem(PILLAR_TOOLS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        macroLabels: Array.isArray(parsed.macroLabels) ? parsed.macroLabels : [],
        workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
        sleepWindows: Array.isArray(parsed.sleepWindows) ? parsed.sleepWindows : [],
        sleepSchedules: Array.isArray(parsed.sleepSchedules) ? parsed.sleepSchedules : [],
        hydrationGlasses: Number.isFinite(parsed.hydrationGlasses) ? parsed.hydrationGlasses : 0,
        recentMeals: Array.isArray(parsed.recentMeals) ? parsed.recentMeals : [],
        supplements: Array.isArray(parsed.supplements) ? parsed.supplements : [],
      };
    }
  } catch { /* ignore storage errors */ }
  return emptyPillarToolsState();
}
let pillarToolsState = loadPillarToolsState();
function savePillarToolsState() {
  try {
    window.localStorage.setItem(PILLAR_TOOLS_STORAGE_KEY, JSON.stringify(pillarToolsState));
  } catch { /* ignore storage errors */ }
}

const ptEls = {
  hydrationDisplay: $('hydration-count-display'),
  btnHydrationAdd: $('btn-hydration-add'),
  btnHydrationUndo: $('btn-hydration-undo'),
  macroForm: $('macro-label-form'),
  macroName: $('macro-label-name'),
  macroP: $('macro-protein'),
  macroC: $('macro-carbs'),
  macroF: $('macro-fat'),
  macroFib: $('macro-fiber'),
  macroFeedback: $('macro-label-feedback'),
  macroList: $('macro-label-list'),
  workoutSummary: $('workout-summary-grid'),
  workoutForm: $('workout-rpe-form'),
  workoutActivity: $('workout-activity'),
  workoutDur: $('workout-duration'),
  workoutRpe: $('workout-rpe'),
  workoutRpeVal: $('workout-rpe-val'),
  workoutSplits: $('workout-splits'),
  workoutFeedback: $('workout-rpe-feedback'),
  workoutList: $('workout-rpe-list'),
  sleepGrid: $('sleep-consistency-grid'),
  sleepForm: $('sleep-window-form'),
  sleepBed: $('sleep-bedtime'),
  sleepWake: $('sleep-waketime'),
  sleepReady: $('sleep-readiness'),
  sleepFeedback: $('sleep-window-feedback'),
  breathSelect: $('breath-cadence-select'),
  btnBreathStart: $('btn-breath-start'),
  btnBreathCancel: $('btn-breath-cancel'),
  breathBox: $('breath-live-box'),
  breathRing: $('breath-ring'),
  breathCount: $('breath-count'),
  breathTitle: $('breath-phase-title'),
  breathCue: $('breath-phase-cue'),
  breathFeedback: $('breath-feedback'),
  belongingVal: $('belonging-strength-val'),
  aqiForm: $('aqi-classify-form'),
  aqiVal: $('aqi-val-input'),
  aqiSrc: $('aqi-src-input'),
  aqiDate: $('aqi-date-input'),
  aqiResult: $('aqi-result-box'),
};

function renderPillarPowerTools() {
  // 1a. Cal AI-inspired 1-tap hydration counter & recent meals re-use strip
  const recentStrip = $('recent-meals-strip');
  if (recentStrip) {
    const recents = pillarToolsState.recentMeals || [];
    recentStrip.innerHTML = recents.map(
      (m, idx) => `<button class="chip chip-safe" type="button" data-recent-meal-idx="${idx}">↻ ${escapeHtml(m.mealLabel)}: ${escapeHtml(m.itemsText)} (${escapeHtml(m.portion)})</button>`,
    ).join('');
  }
  if (ptEls.hydrationDisplay) {
    const h = buildHydrationSummary(pillarToolsState.hydrationGlasses);
    ptEls.hydrationDisplay.textContent = `${h.glasses} glass${h.glasses === 1 ? '' : 'es'} (~${h.approxMl} ml)`;
  }
  // 1b. Food label macros + Cronometer-inspired breakdown summary (missing != 0)
  const macroGrid = $('macro-breakdown-grid');
  if (macroGrid) {
    const sum = summarizeLabelMacros(pillarToolsState.macroLabels);
    const fmt = (v, u) => (v === null ? 'Unknown' : `${v}${u}`);
    macroGrid.innerHTML = `
      <div class="metric"><div class="metric-val">${sum.itemCount}</div><div class="metric-label">Entered Foods</div></div>
      <div class="metric"><div class="metric-val">${fmt(sum.knownProteinG, 'g')}</div><div class="metric-label">Known Protein</div></div>
      <div class="metric"><div class="metric-val">${fmt(sum.knownCarbsG, 'g')}</div><div class="metric-label">Known Carbs</div></div>
      <div class="metric"><div class="metric-val">${fmt(sum.knownFatG, 'g')}</div><div class="metric-label">Known Fat</div></div>
      <div class="metric"><div class="metric-val">${sum.incompleteCount}</div><div class="metric-label">Partial / Unknown</div></div>
    `;
  }
  if (ptEls.macroList) {
    ptEls.macroList.innerHTML = pillarToolsState.macroLabels.slice(0, 5).map((m) => {
      const p = m.proteinG === null ? 'unknown' : `${m.proteinG}g`;
      const c = m.carbsG === null ? 'unknown' : `${m.carbsG}g`;
      const f = m.fatG === null ? 'unknown' : `${m.fatG}g`;
      const kcal = m.kcalFromUserMacros === null ? 'kcal unknown' : `${m.kcalFromUserMacros} kcal (from user macros)`;
      return `<li><strong>${escapeHtml(m.label)}</strong> · P: ${p} · C: ${c} · F: ${f} · ${kcal}</li>`;
    }).join('') || '<li class="micro-status">No label macro entries yet.</li>';
  }
  // 2. Exercise RPE summary
  if (ptEls.workoutSummary) {
    const s = summarizeWorkouts(pillarToolsState.workouts);
    ptEls.workoutSummary.innerHTML = `
      <div class="metric"><div class="metric-val">${s.sessions}</div><div class="metric-label">Sessions</div></div>
      <div class="metric"><div class="metric-val">${s.totalMin}m</div><div class="metric-label">Total Time</div></div>
      <div class="metric"><div class="metric-val">${s.totalLoad}</div><div class="metric-label">sRPE Load</div></div>
      <div class="metric"><div class="metric-val">${s.avgRpe ?? '—'}</div><div class="metric-label">Avg RPE</div></div>
    `;
  }
  if (ptEls.workoutList) {
    ptEls.workoutList.innerHTML = pillarToolsState.workouts.slice(0, 5).map(
      (w) => {
        const watchBits = [];
        if (w.watchAvgHrBpm !== null && w.watchAvgHrBpm !== undefined) watchBits.push(`HR ${w.watchAvgHrBpm} bpm`);
        if (w.watchDistanceKm !== null && w.watchDistanceKm !== undefined) watchBits.push(`${w.watchDistanceKm} km`);
        const watchText = watchBits.length ? ` · Watch manual: ${watchBits.join(', ')} (not connected)` : '';
        return `<li><strong>${escapeHtml(w.activity)}</strong> · ${w.durationMin} min · RPE ${w.rpe}/10 (${escapeHtml(w.effortBand)}) · Load ${w.effortLoad}${w.splitsNote ? ` · ${escapeHtml(w.splitsNote)}` : ''}${watchText}</li>`;
      },
    ).join('') || '<li class="micro-status">No manual RPE workouts logged yet.</li>';
  }
  // 3. Sleep consistency
  if (ptEls.sleepGrid) {
    const sc = computeSleepConsistency(pillarToolsState.sleepWindows);
    ptEls.sleepGrid.innerHTML = `
      <div class="metric"><div class="metric-val">${sc.nights}</div><div class="metric-label">Nights Logged</div></div>
      <div class="metric"><div class="metric-val">${sc.avgHours === null ? '—' : `${sc.avgHours}h`}</div><div class="metric-label">Avg Self-Reported</div></div>
      <div class="metric"><div class="metric-val">${sc.bedtimeSpreadMin === null ? '—' : `${sc.bedtimeSpreadMin}m`}</div><div class="metric-label">Bedtime Spread</div></div>
    `;
  }
  // 5. Belongingness Loop-inspired habit strength
  if (ptEls.belongingVal) {
    const st = computeConnectionHabitStrength(memory.state.communityNotes || []);
    ptEls.belongingVal.textContent = `${st.scorePct}% connection strength · ${st.activeDays14d} active day${st.activeDays14d === 1 ? '' : 's'} (14d)`;
  }
  // 8. Apple Watch-inspired local sleep schedules
  const schedList = $('sleep-schedule-list');
  if (schedList) {
    schedList.innerHTML = (pillarToolsState.sleepSchedules || []).map(
      (s) => `<li><strong>${escapeHtml(s.label)}</strong> (${escapeHtml(s.days.join(', '))}) · ${escapeHtml(s.bedtime)}–${escapeHtml(s.wakeTime)} (~${s.plannedHours}h) · <span class="micro-status">local reference only</span></li>`,
    ).join('') || '<li class="micro-status">No local sleep schedules saved yet.</li>';
  }
  // 9. User-reported supplement / protein-shake list
  const suppList = $('supp-list');
  if (suppList) {
    suppList.innerHTML = (pillarToolsState.supplements || []).slice(0, 5).map((s, idx) => {
      const prot = s.labelProteinG === null ? 'protein unknown' : `${s.labelProteinG}g protein (from label)`;
      return `<li><strong>${escapeHtml(s.productName)}</strong> · ${escapeHtml(s.amount)} · ${escapeHtml(s.timing)} · ${prot}${s.labelNote ? ` · ${escapeHtml(s.labelNote)}` : ''} <button class="btn-link" type="button" data-edit-supp-idx="${idx}">Edit</button></li>`;
    }).join('') || '<li class="micro-status">No supplement or shake entries yet.</li>';
  }
}

$('recent-meals-strip')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-recent-meal-idx]');
  if (!btn || !els.mealForm) return;
  const item = (pillarToolsState.recentMeals || [])[Number(btn.dataset.recentMealIdx)];
  if (!item) return;
  els.mealLabelSelect.value = item.mealLabel;
  els.mealPortionSelect.value = item.portion;
  els.mealItemsInput.value = item.itemsText;
  els.mealForm.dispatchEvent(new Event('submit', { cancelable: true }));
});

ptEls.btnHydrationAdd?.addEventListener('click', () => {
  pillarToolsState.hydrationGlasses = Math.min(40, (pillarToolsState.hydrationGlasses || 0) + 1);
  savePillarToolsState();
  renderPillarPowerTools();
});
ptEls.btnHydrationUndo?.addEventListener('click', () => {
  pillarToolsState.hydrationGlasses = Math.max(0, (pillarToolsState.hydrationGlasses || 0) - 1);
  savePillarToolsState();
  renderPillarPowerTools();
});

ptEls.macroForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildUserLabelMacroEntry({
    label: ptEls.macroName?.value,
    proteinG: ptEls.macroP?.value,
    carbsG: ptEls.macroC?.value,
    fatG: ptEls.macroF?.value,
    fiberG: ptEls.macroFib?.value,
  });
  if (!res.ok) {
    if (ptEls.macroFeedback) ptEls.macroFeedback.textContent = res.error;
    return;
  }
  pillarToolsState.macroLabels.unshift(res.entry);
  savePillarToolsState();
  memory.addEntry({
    pillar: 'food',
    summary: `Label macros: ${res.entry.label} (${res.entry.kcalProvenance})`,
    value: res.entry.kcalFromUserMacros,
    unit: res.entry.kcalFromUserMacros === null ? '' : 'kcal',
    provenance: 'user-entered',
    localOnly: true,
  });
  ptEls.macroForm.reset();
  if (ptEls.macroFeedback) {
    ptEls.macroFeedback.textContent = `Logged "${res.entry.label}" locally (${res.entry.kcalProvenance}; no adequacy claim).`;
  }
  renderAll();
});

ptEls.workoutRpe?.addEventListener('input', () => {
  if (ptEls.workoutRpeVal) ptEls.workoutRpeVal.textContent = ptEls.workoutRpe.value;
});

ptEls.workoutForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildManualWorkoutEntry({
    activity: ptEls.workoutActivity?.value,
    durationMin: ptEls.workoutDur?.value,
    rpe: ptEls.workoutRpe?.value,
    splitsNote: ptEls.workoutSplits?.value,
    watchAvgHrBpm: $('workout-watch-hr')?.value,
    watchDistanceKm: $('workout-watch-dist')?.value,
  });
  if (!res.ok) {
    if (ptEls.workoutFeedback) ptEls.workoutFeedback.textContent = res.error;
    return;
  }
  pillarToolsState.workouts.unshift(res.entry);
  savePillarToolsState();
  memory.addEntry({
    pillar: 'exercise',
    summary: `${res.entry.activity} ${res.entry.durationMin} min · RPE ${res.entry.rpe}/10 (sRPE load ${res.entry.effortLoad}${res.entry.watchAvgHrBpm ? `, manual Watch HR ${res.entry.watchAvgHrBpm} bpm` : ''})`,
    value: res.entry.durationMin,
    unit: 'min',
    provenance: 'user-entered',
    localOnly: true,
  });
  if (ptEls.workoutDur) ptEls.workoutDur.value = '';
  if (ptEls.workoutSplits) ptEls.workoutSplits.value = '';
  if ($('workout-watch-hr')) $('workout-watch-hr').value = '';
  if ($('workout-watch-dist')) $('workout-watch-dist').value = '';
  if (ptEls.workoutFeedback) ptEls.workoutFeedback.textContent = `Logged ${res.entry.activity} locally (${res.entry.sensorNote})`;
  renderAll();
});

ptEls.sleepForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildSleepWindowEntry({
    bedtime: ptEls.sleepBed?.value,
    wakeTime: ptEls.sleepWake?.value,
    readiness: ptEls.sleepReady?.value,
  });
  if (!res.ok) {
    if (ptEls.sleepFeedback) ptEls.sleepFeedback.textContent = res.error;
    return;
  }
  pillarToolsState.sleepWindows.unshift(res.entry);
  savePillarToolsState();
  memory.addEntry({
    pillar: 'sleep',
    summary: `Self-reported sleep ${res.entry.durationHours}h (${res.entry.bedtime}–${res.entry.wakeTime}, readiness ${res.entry.readiness}/5)`,
    value: res.entry.durationHours,
    unit: 'hours',
    provenance: 'user-entered',
    localOnly: true,
  });
  if (ptEls.sleepFeedback) ptEls.sleepFeedback.textContent = `Logged ${res.entry.durationHours}h locally. Sleep stages unknown; never wear glasses overnight.`;
  renderAll();
});

let breathTimer = null;
let breathElapsed = 0;
let breathLastLabel = '';
function stopBreathTimer() {
  if (breathTimer) {
    clearInterval(breathTimer);
    breathTimer = null;
  }
  breathElapsed = 0;
  breathLastLabel = '';
  if (ptEls.breathBox) ptEls.breathBox.hidden = true;
  if (ptEls.btnBreathCancel) ptEls.btnBreathCancel.hidden = true;
  if (ptEls.btnBreathStart) ptEls.btnBreathStart.disabled = false;
}
ptEls.btnBreathStart?.addEventListener('click', () => {
  const cadenceId = ptEls.breathSelect?.value || 'box';
  const totalSec = getBreathCadenceDuration(cadenceId);
  if (!totalSec) return;
  stopBreathTimer();
  speech.stopAll();
  if (ptEls.breathBox) ptEls.breathBox.hidden = false;
  if (ptEls.btnBreathCancel) ptEls.btnBreathCancel.hidden = false;
  if (ptEls.btnBreathStart) ptEls.btnBreathStart.disabled = true;

  const paint = () => {
    const st = getBreathStepAtSecond(cadenceId, breathElapsed);
    if (!st) return;
    if (ptEls.breathCount) ptEls.breathCount.textContent = String(st.remainingSec);
    if (ptEls.breathRing) ptEls.breathRing.style.setProperty('--p', String(st.progress));
    if (ptEls.breathTitle) ptEls.breathTitle.textContent = `${st.label} (Cycle ${st.cycle}/${st.totalCycles})`;
    if (ptEls.breathCue) ptEls.breathCue.textContent = st.cue;
    const key = `${st.cycle}-${st.label}`;
    if (key !== breathLastLabel && memory.state.settings.voiceOutputEnabled) {
      breathLastLabel = key;
      speakLocalFallback(st.cue, 'en');
    }
  };
  paint();
  breathTimer = setInterval(() => {
    breathElapsed += 1;
    if (breathElapsed >= totalSec) {
      stopBreathTimer();
      const name = BREATH_CADENCES[cadenceId]?.name || cadenceId;
      memory.addEntry({
        pillar: 'stress',
        summary: `Completed ${name} open-ear breathwork (${totalSec}s, app-timer; non-diagnostic)`,
        value: totalSec,
        unit: 'sec',
        provenance: 'app-timer',
        localOnly: true,
      });
      if (ptEls.breathFeedback) ptEls.breathFeedback.textContent = `Completed ${name} — logged locally (app-timer, $0.00).`;
      renderAll();
      return;
    }
    paint();
  }, 1000);
});
ptEls.btnBreathCancel?.addEventListener('click', () => {
  stopBreathTimer();
  speech.stopAll();
  if (ptEls.breathFeedback) ptEls.breathFeedback.textContent = 'Breathwork cancelled — nothing logged.';
});

ptEls.aqiForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = classifyDatedExternalAqi({
    aqiValue: ptEls.aqiVal?.value,
    sourceName: ptEls.aqiSrc?.value,
    observedDate: ptEls.aqiDate?.value,
  });
  if (!res.ok) {
    if (ptEls.aqiResult) ptEls.aqiResult.textContent = res.error;
    return;
  }
  if (ptEls.aqiResult) {
    ptEls.aqiResult.textContent = `AQI ${res.aqiValue} (${res.band}) · Source: ${res.sourceName} (${res.observedDate}). ${res.habitTip} ${res.safetyDisclaimer}`;
  }
});

// Sound Environment: Opt-in local relative RMS indicator (no recording/dB SPL) & subjective log
const soundController = new RelativeSoundController({
  mediaDevices: navigator.mediaDevices || null,
  isSecureContext: window.isSecureContext,
  AudioContextCtor: window.AudioContext || window.webkitAudioContext || null,
});
let soundPollTimer = null;

function stopSoundCheck(label = 'Sound Meter: Stopped (this tab\'s mic track stopped)') {
  if (soundPollTimer) {
    clearInterval(soundPollTimer);
    soundPollTimer = null;
  }
  soundController.stop('user-stop');
  const btn = $('btn-sound-check');
  const badge = $('sound-meter-badge');
  if (btn) {
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '🎙️ Start Relative Sound Check (Opt-In)';
  }
  if (badge) {
    badge.textContent = label;
    badge.className = 'prov prov-unknown';
  }
}

window.addEventListener?.('pagehide', () => stopSoundCheck('Sound Meter: Stopped (this tab\'s mic track stopped)'));
document.addEventListener?.('visibilitychange', () => {
  if (document.hidden) stopSoundCheck('Sound Meter: Stopped when hidden (this tab\'s mic track stopped)');
});

$('btn-sound-check')?.addEventListener('click', async () => {
  if (soundController.isActive || soundController.isPending) {
    stopSoundCheck('Sound Meter: Stopped (this tab\'s mic track stopped)');
    return;
  }
  const btn = $('btn-sound-check');
  const badge = $('sound-meter-badge');
  const statusEl = $('sound-meter-status');
  if (btn) {
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = '⏹ Cancel Mic Prompt';
  }
  if (badge) {
    badge.textContent = 'Sound Meter: Waiting for browser permission…';
    badge.className = 'prov prov-warn';
  }
  const res = await soundController.start({ userInitiated: true });
  if (!res.ok) {
    if (btn) {
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = '🎙️ Start Relative Sound Check (Opt-In)';
    }
    if (badge) {
      badge.textContent = res.code === 'CANCELLED_WHILE_PENDING'
        ? 'Sound Meter: Cancelled (this tab\'s mic track stopped)'
        : `Sound Meter: ${res.code}`;
      badge.className = res.code === 'CANCELLED_WHILE_PENDING' ? 'prov prov-unknown' : 'prov prov-unavail';
    }
    if (statusEl) statusEl.textContent = res.message;
    return;
  }
  if (btn) {
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = '⏹ Stop Sound Check';
  }
  if (badge) {
    badge.textContent = 'Sound Meter: ON (uncalibrated relative · not recorded)';
    badge.className = 'prov prov-ok';
  }
  soundPollTimer = setInterval(() => {
    const sample = soundController.sample();
    if (sample && statusEl) {
      statusEl.textContent = `Relative level: ${sample.relativeScore}/100 · ${sample.band}. ${sample.suggestedAction} (${sample.uncertaintyNote})`;
    }
  }, 500);
});

$('sound-subjective-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildSubjectiveSoundNote({
    level: $('sound-level-select')?.value,
    note: $('sound-note-input')?.value,
    actionId: $('sound-action-select')?.value,
  });
  if (!res.ok) return;
  if ($('sound-action-select')?.value === 'mute-in-noise' && memory.state.settings.voiceOutputEnabled) {
    memory.state.settings.voiceOutputEnabled = false;
    memory.persist?.();
    speech.setMuted(true);
  }
  memory.addEntry({
    pillar: 'environment',
    summary: `Subjective sound: ${res.entry.level}${res.entry.note ? ` (${res.entry.note})` : ''} · Action: ${res.entry.chosenAction} [not dB SPL]`,
    value: null,
    unit: '',
    provenance: 'user-entered',
    localOnly: true,
  });
  if ($('sound-note-input')) $('sound-note-input').value = '';
  const fb = $('sound-subjective-feedback');
  if (fb) fb.textContent = `Saved subjective sound note locally (${res.entry.chosenAction}; uncalibrated, no mic required).`;
  renderAll();
});

// Multi-schedule sleep planner (Apple Watch-inspired, local reference only)
$('sleep-schedule-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const days = Array.from(document.querySelectorAll('input[name="sched-day"]:checked')).map((el) => el.value);
  const res = buildSleepSchedule({
    label: $('sched-label')?.value,
    days,
    bedtime: $('sched-bed')?.value,
    wakeTime: $('sched-wake')?.value,
  });
  const fb = $('sleep-schedule-feedback');
  if (!res.ok) {
    if (fb) fb.textContent = res.error;
    return;
  }
  pillarToolsState.sleepSchedules.unshift(res.schedule);
  savePillarToolsState();
  if ($('sched-label')) $('sched-label').value = '';
  if (fb) fb.textContent = `Saved "${res.schedule.label}" locally. ${res.schedule.hardwareDisclaimer}`;
  renderAll();
});

// Optional self-reported eating window (no fasting prescription / no circadian measurement)
$('eating-window-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildEatingWindowEntry({
    firstMealTime: $('eat-first-time')?.value,
    lastMealTime: $('eat-last-time')?.value,
    note: $('eat-window-note')?.value,
  });
  const fb = $('eating-window-feedback');
  if (!res.ok) {
    if (fb) fb.textContent = res.error;
    return;
  }
  if (res.skipped) {
    if (fb) fb.textContent = res.entry.circadianDisclaimer;
    return;
  }
  const spanText = res.entry.eatingSpanHours === null ? 'span unknown' : `~${res.entry.eatingSpanHours}h span`;
  memory.addEntry({
    pillar: 'food',
    summary: `Self-reported eating window: ${res.entry.firstMealTime || 'unknown'}–${res.entry.lastMealTime || 'unknown'} (${spanText})${res.entry.note ? ` · ${res.entry.note}` : ''}`,
    value: res.entry.eatingSpanHours,
    unit: res.entry.eatingSpanHours === null ? '' : 'hours',
    provenance: 'user-entered',
    localOnly: true,
  });
  if ($('eat-window-note')) $('eat-window-note').value = '';
  if (fb) fb.textContent = `Logged eating window locally (${spanText}). ${res.entry.circadianDisclaimer}`;
  renderAll();
});

// NCCIH meditation types + glasses-suitable eye-soothing modes (optional & stoppable)
const medSafetyEl = $('meditation-safety-note');
if (medSafetyEl) medSafetyEl.textContent = MEDITATION_SAFETY_NOTE;
const eyeModesEl = $('eye-soothe-modes');
if (eyeModesEl) {
  eyeModesEl.innerHTML = STRESS_MEDITATION_AND_EYE_MODES.map(
    (m) => `<button class="chip ${m.safeWhileMoving ? 'chip-safe' : 'chip-warn'}" type="button" data-soothe-id="${m.id}">${m.name}</button>`,
  ).join('');
  eyeModesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-soothe-id]');
    if (!btn) return;
    const mode = STRESS_MEDITATION_AND_EYE_MODES.find((x) => x.id === btn.dataset.sootheId);
    if (!mode) return;
    speech.stopAll();
    const box = $('eye-soothe-active');
    if (box) box.hidden = false;
    if ($('eye-soothe-tag')) $('eye-soothe-tag').textContent = `${mode.category} · ${mode.safetyTag}`;
    if ($('eye-soothe-title')) $('eye-soothe-title').textContent = mode.name;
    if ($('eye-soothe-cue')) $('eye-soothe-cue').textContent = mode.cue;
    if (memory.state.settings.voiceOutputEnabled) {
      speakLocalFallback(mode.cue, 'en');
    }
  });
}
$('btn-eye-soothe-stop')?.addEventListener('click', () => {
  speech.stopAll();
  const box = $('eye-soothe-active');
  if (box) box.hidden = true;
});

// Supplement / protein-shake log (user-reported only; no dosing advice; editable label values)
$('supplement-log-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildSupplementEntry({
    productName: $('supp-product')?.value,
    amount: $('supp-amount')?.value,
    timing: $('supp-timing')?.value,
    labelProteinG: $('supp-label-protein')?.value,
    labelNote: $('supp-label-note')?.value,
  });
  const fb = $('supp-feedback');
  if (!res.ok) {
    if (fb) fb.textContent = res.error;
    return;
  }
  pillarToolsState.supplements.unshift(res.entry);
  savePillarToolsState();
  memory.addEntry({
    pillar: 'food',
    summary: `User-reported ${res.entry.productName} (${res.entry.amount}, ${res.entry.timing}; ${res.entry.labelProteinG === null ? 'protein unknown' : `${res.entry.labelProteinG}g label protein`})`,
    value: res.entry.labelProteinG,
    unit: res.entry.labelProteinG === null ? '' : 'g',
    provenance: 'user-entered',
    localOnly: true,
  });
  $('supplement-log-form').reset();
  if (fb) fb.textContent = `Logged "${res.entry.productName}" locally. ${res.entry.containerDisclaimer}`;
  renderAll();
});

$('supp-list')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-edit-supp-idx]');
  if (!btn) return;
  const item = (pillarToolsState.supplements || [])[Number(btn.dataset.editSuppIdx)];
  if (!item) return;
  if ($('supp-product')) $('supp-product').value = item.productName;
  if ($('supp-amount')) $('supp-amount').value = item.amount;
  if ($('supp-timing')) $('supp-timing').value = item.timing;
  if ($('supp-label-protein')) $('supp-label-protein').value = item.labelProteinG ?? '';
  if ($('supp-label-note')) $('supp-label-note').value = item.labelNote || '';
  $('supp-product')?.focus?.();
});

// Optional subjective stress check-in & user-selected stoppable audio
function playSelectedStressAudio(audioId) {
  speech.stopAll();
  const opt = STRESS_AUDIO_OPTIONS.find((a) => a.id === audioId);
  if (!opt || opt.kind === 'none') return;
  if (opt.kind === 'local-tts') {
    speakLocalFallback(opt.cue, 'en');
  } else if (opt.kind === 'prerecorded-aditi') {
    speech.playAudioUrl(ADITI_URL, ADITI_LABEL);
  } else if (opt.kind === 'prerecorded-fola') {
    speech.playAudioUrl(FOLA_URL, FOLA_LABEL);
  }
}

$('btn-stress-audio-play')?.addEventListener('click', () => {
  playSelectedStressAudio($('stress-audio-select')?.value || 'none');
});
$('btn-stress-audio-stop')?.addEventListener('click', () => {
  speech.stopAll();
  const fb = $('stress-checkin-feedback');
  if (fb) fb.textContent = 'Stopped stress audio.';
});

$('stress-checkin-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = buildStressCheckInEntry({
    level: $('stress-level-select')?.value,
    note: $('stress-checkin-note')?.value,
    audioId: $('stress-audio-select')?.value,
  });
  const fb = $('stress-checkin-feedback');
  if (!res.ok) {
    if (fb) fb.textContent = res.error;
    return;
  }
  memory.addEntry({
    pillar: 'stress',
    summary: `Subjective stress ${res.entry.level}/5 (${res.entry.levelLabel})${res.entry.note ? `: ${res.entry.note}` : ''} [self-reported only]`,
    value: res.entry.level,
    unit: '/5',
    provenance: 'user-entered',
    localOnly: true,
  });
  if ($('stress-checkin-note')) $('stress-checkin-note').value = '';
  if (fb) fb.textContent = `Logged subjective stress ${res.entry.level}/5 locally. ${res.entry.inferenceDisclaimer}`;
  renderAll();
});

// Fictional concept preview: B Frame Owners Circle (offline only, zero transmission/membership)
const circleDiscEl = $('owners-circle-disclaimer');
if (circleDiscEl) circleDiscEl.textContent = COMMUNITY_CONCEPT_DISCLAIMER;
const circleCardsEl = $('owners-circle-cards');
if (circleCardsEl) {
  circleCardsEl.innerHTML = FICTIONAL_OWNERS_CIRCLE_PROMPTS.map(
    (c) => `
      <article class="ritual-card" style="padding:12px;">
        <div>
          <div class="ritual-card-head">
            <span class="ritual-card-title">${c.title}</span>
            <span class="prov prov-warn">${c.activityType} · Fictional</span>
          </div>
          <div class="ritual-angle">${c.glassesFeature}</div>
          <p class="micro-status" style="margin:6px 0 0;">${c.prompt}</p>
        </div>
        <div class="ritual-card-actions" style="padding:8px 0 0;">
          <button class="btn btn-subtle btn-sm" type="button" data-circle-id="${c.id}">✓ Try Locally (Offline Demo)</button>
        </div>
      </article>
    `,
  ).join('');
  circleCardsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-circle-id]');
    if (!btn) return;
    const item = FICTIONAL_OWNERS_CIRCLE_PROMPTS.find((x) => x.id === btn.dataset.circleId);
    if (!item) return;
    const res = buildLocalCommunityCheckIn({ mode: 'owners-circle-concept', text: `${item.title} (fictional concept): ${item.prompt}` });
    if (res.ok) {
      memory.addCommunityNote(res.note.text);
      const fb = $('owners-circle-feedback');
      if (fb) fb.textContent = `Logged "${item.title}" locally only (fictional concept — zero verified members or network transmission).`;
      renderAll();
    }
  });
}
// Non-destructive cleanup: remove only accidental blank "Local concept idea:" records without touching legitimate entries
if (Array.isArray(memory.state.communityNotes)) {
  const beforeLen = memory.state.communityNotes.length;
  memory.state.communityNotes = memory.state.communityNotes.filter((n) => !isAccidentalEmptyConceptNote(n));
  if (memory.state.communityNotes.length !== beforeLen) {
    memory.persist?.();
  }
}

$('owners-circle-idea-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('owners-circle-idea-input');
  const res = buildLocalCommunityCheckIn({
    mode: 'owners-circle-concept',
    text: input?.value || '',
    prefix: 'Local concept idea:',
  });
  const fb = $('owners-circle-feedback');
  if (!res.ok) {
    if (fb) fb.textContent = res.error;
    input?.focus?.();
    return;
  }
  memory.addCommunityNote(res.note.text);
  if (input) input.value = '';
  if (fb) fb.textContent = 'Saved your activity concept locally only (offline demo — nothing shared or transmitted).';
  renderAll();
});

renderCapabilities();
updateConnectivityUI();
// Refresh "today" when the app is reopened, for example the next morning.
document.addEventListener?.('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !eyeBreakTimer && !activeRitualId && !blinkTimer) renderAll();
});

import { setupPillarCheckIn } from './pillarUI.mjs';
const resetPillarCheckIn = setupPillarCheckIn(memory, renderAll);
