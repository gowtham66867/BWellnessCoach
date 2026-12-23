/**
 * Opt-In Local Relative Ambient Sound Indicator & Subjective Sound Check-In.
 *
 * Designed for B by Lenskart's microphones & open-ear speakers (phone stand-in):
 * - NEVER records, stores, or transmits audio (zero MediaRecorder, zero upload).
 * - NEVER claims calibrated dB SPL, OSHA/WHO exposure compliance, or hearing-risk diagnosis.
 * - Starts ONLY on explicit user click; releases all audio tracks & closes AudioContext
 *   on Stop, tab exit, visibility change, page hide, or error.
 * - Provides a zero-mic voluntary subjective sound note fallback with user-chosen actions.
 */

export const SOUND_USER_ACTIONS = [
  { id: 'keep-normal', label: 'Keep open-ear audio normal' },
  { id: 'mute-in-noise', label: 'Mute open-ear voice in noisy area' },
  { id: 'seek-quiet', label: 'Take a brief break in a quieter spot' },
  { id: 'outdoor-caution', label: 'Keep open-ear clear for traffic awareness' },
];

export const SUBJECTIVE_SOUND_LEVELS = ['Quiet', 'Moderate', 'Busy (street/office)', 'Loud (traffic/crowd)'];

export function classifyRelativeRms(rms) {
  const val = Number.isFinite(rms) ? Math.max(0, Math.min(1, rms)) : 0;
  const relativeScore = Math.min(100, Math.round(Math.sqrt(val) * 140));
  let band = 'Quiet (relative)';
  let suggestedAction = 'Open-ear audio should be easy to hear at comfortable volume.';
  if (relativeScore >= 65) {
    band = 'Loud (uncalibrated relative)';
    suggestedAction = 'Consider muting open-ear voice output or stepping into a quieter spot.';
  } else if (relativeScore >= 38) {
    band = 'Busy (uncalibrated relative)';
    suggestedAction = 'Keep open-ear volume comfortable and stay aware of surroundings.';
  } else if (relativeScore >= 16) {
    band = 'Moderate (uncalibrated relative)';
    suggestedAction = 'Typical ambient sound; optional open-ear cues work normally.';
  }
  return {
    relativeScore,
    band,
    suggestedAction,
    calibratedDbSpl: false,
    healthClaim: 'none',
    recorded: false,
    transmitted: false,
    provenance: 'uncalibrated-local-mic-rms',
    uncertaintyNote: 'Uncalibrated phone-mic relative estimate only — not dB SPL and not a hearing-safety measurement.',
  };
}

export function buildSubjectiveSoundNote({ level = 'Moderate', note = '', actionId = 'keep-normal' } = {}) {
  const lvl = SUBJECTIVE_SOUND_LEVELS.includes(level) ? level : 'Moderate';
  const act = SOUND_USER_ACTIONS.find((a) => a.id === actionId) || SOUND_USER_ACTIONS[0];
  return {
    ok: true,
    entry: {
      id: `snd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      level: lvl,
      note: String(note || '').trim().slice(0, 140),
      chosenAction: act.label,
      calibratedDbSpl: false,
      healthClaim: 'none',
      provenance: 'user-entered-subjective-sound',
      timestamp: new Date().toISOString(),
    },
  };
}

export class RelativeSoundController {
  constructor({ mediaDevices = null, isSecureContext = true, AudioContextCtor = null } = {}) {
    this.mediaDevices = mediaDevices;
    this.isSecureContext = Boolean(isSecureContext);
    this.AudioContextCtor = AudioContextCtor;
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.isActive = false;
    this.isPending = false;
    this.sessionToken = 0;
  }

  _stopStreamTracks(stream) {
    let released = 0;
    if (stream && typeof stream.getTracks === 'function') {
      for (const t of stream.getTracks()) {
        try {
          t.stop();
          released += 1;
        } catch { /* ignore */ }
      }
    }
    return released;
  }

  async start({ userInitiated = false } = {}) {
    if (!userInitiated) {
      return { ok: false, code: 'USER_ACTION_REQUIRED', message: 'Relative sound check requires explicit user click.' };
    }
    if (!this.isSecureContext || !this.mediaDevices?.getUserMedia || !this.AudioContextCtor) {
      return {
        ok: false,
        code: 'INSECURE_OR_UNSUPPORTED',
        message: 'Local mic meter requires localhost/CA-trusted HTTPS and Web Audio. Use the subjective note below instead.',
      };
    }
    if (this.isActive) return { ok: true, alreadyActive: true };
    if (this.isPending) {
      return { ok: false, code: 'PERMISSION_PENDING', message: 'Microphone permission prompt is already pending.' };
    }

    const myToken = ++this.sessionToken;
    this.isPending = true;

    try {
      const stream = await this.mediaDevices.getUserMedia({ audio: true, video: false });
      // Race guard: if stop() / tab-exit / pagehide happened while permission was pending,
      // explicitly stop every late-arriving track and never activate audio processing.
      if (myToken !== this.sessionToken || !this.isPending) {
        const releasedLateTracks = this._stopStreamTracks(stream);
        return {
          ok: false,
          code: 'CANCELLED_WHILE_PENDING',
          releasedLateTracks,
          message: 'Mic request was cancelled before grant; late-arriving track stopped.',
        };
      }
      this.isPending = false;
      this.stream = stream;
      this.audioCtx = new this.AudioContextCtor();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      source.connect(this.analyser);
      this.isActive = true;
      return {
        ok: true,
        recorded: false,
        transmitted: false,
        calibratedDbSpl: false,
        provenance: 'uncalibrated-local-mic-rms',
      };
    } catch (err) {
      const wasCancelled = myToken !== this.sessionToken || !this.isPending;
      this.isPending = false;
      if (wasCancelled) {
        return {
          ok: false,
          code: 'CANCELLED_WHILE_PENDING',
          releasedLateTracks: 0,
          message: 'Mic request was cancelled before completion.',
        };
      }
      this.stop('error');
      return {
        ok: false,
        code: err?.name || 'MIC_ERROR',
        message: `Microphone unavailable or denied (${err?.name || 'Error'}). Use the subjective sound note below.`,
      };
    }
  }

  sample() {
    if (!this.isActive || !this.analyser) return null;
    const buf = new Float32Array(this.analyser.fftSize || 512);
    this.analyser.getFloatTimeDomainData(buf);
    let sumSq = 0;
    for (let i = 0; i < buf.length; i += 1) sumSq += buf[i] * buf[i];
    const rms = Math.sqrt(sumSq / buf.length);
    return classifyRelativeRms(rms);
  }

  stop(reason = 'user-stop') {
    const cancelledPending = this.isPending;
    this.sessionToken += 1;
    this.isPending = false;
    const releasedTracks = this._stopStreamTracks(this.stream);
    if (this.audioCtx && typeof this.audioCtx.close === 'function') {
      try {
        this.audioCtx.close();
      } catch { /* ignore */ }
    }
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.isActive = false;
    return {
      ok: true,
      reason,
      releasedTracks,
      cancelledPending,
      scopeNote: 'Stopped this tab\'s audio track (does not control other tabs or apps using the mic).',
    };
  }
}
