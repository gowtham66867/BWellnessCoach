/**
 * Opt-In Phone Camera Preview & One-Shot Local Frame Capture/Discard Controller.
 *
 * Foundation for future on-device poster OCR (e.g. Tesseract.js after approval).
 * Strict honesty & privacy guardrails:
 * - Camera NEVER starts automatically; requires explicit user action.
 * - Stops all MediaStream tracks on Stop, tab exit, page hide, or error.
 * - One-shot frame stays strictly in volatile canvas memory (never uploaded or
 *   persisted to localStorage/IndexedDB).
 * - Capturing a frame does NOT run OCR, prompt-injection scanning on image pixels,
 *   or cloud routing.
 */

export class CameraFrameController {
  constructor({ mediaDevices = null, isSecureContext = true } = {}) {
    this.mediaDevices = mediaDevices;
    this.isSecureContext = Boolean(isSecureContext);
    this.stream = null;
    this.isActive = false;
    this.hasCapturedFrame = false;
    this.capturedFrameMeta = null;
  }

  async start({ userInitiated = false } = {}) {
    if (!userInitiated) {
      return { ok: false, code: 'USER_ACTION_REQUIRED', message: 'Camera requires explicit user opt-in.' };
    }
    if (!this.isSecureContext || !this.mediaDevices || typeof this.mediaDevices.getUserMedia !== 'function') {
      return {
        ok: false,
        code: 'INSECURE_OR_UNSUPPORTED',
        message: 'Camera API requires localhost or CA-trusted HTTPS. Do not bypass certificate warnings.',
      };
    }
    if (this.stream) {
      return { ok: true, alreadyActive: true, stream: this.stream };
    }

    try {
      this.stream = await this.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      this.isActive = true;
      return { ok: true, stream: this.stream, provenance: 'local-camera-preview-no-ocr' };
    } catch (err) {
      if (err?.name === 'OverconstrainedError') {
        try {
          this.stream = await this.mediaDevices.getUserMedia({ video: true, audio: false });
          this.isActive = true;
          return { ok: true, stream: this.stream, fallbackCamera: true, provenance: 'local-camera-preview-no-ocr' };
        } catch (fallbackErr) {
          this.stop('error');
          return {
            ok: false,
            code: fallbackErr?.name || 'CAMERA_ERROR',
            message: `Camera unavailable or denied (${fallbackErr?.name || 'Error'}).`,
          };
        }
      }
      this.stop('error');
      return {
        ok: false,
        code: err?.name || 'CAMERA_ERROR',
        message: `Camera unavailable or denied (${err?.name || 'Error'}).`,
      };
    }
  }

  captureOneShotFrame(videoEl, canvasEl) {
    if (!this.isActive || !this.stream) {
      return { ok: false, code: 'CAMERA_NOT_ACTIVE', message: 'Start camera first before capturing a frame.' };
    }
    const vw = Number(videoEl?.videoWidth || 0);
    const vh = Number(videoEl?.videoHeight || 0);
    if (!videoEl || !canvasEl || vw <= 0 || vh <= 0) {
      return { ok: false, code: 'VIDEO_NOT_READY', message: 'Camera video frame is not ready yet.' };
    }
    try {
      const maxW = 1280;
      const scale = vw > maxW ? maxW / vw : 1;
      const w = Math.max(1, Math.round(vw * scale));
      const h = Math.max(1, Math.round(vh * scale));
      canvasEl.width = w;
      canvasEl.height = h;
      const ctx = canvasEl.getContext('2d');
      if (!ctx || typeof ctx.drawImage !== 'function') {
        throw new Error('2D canvas context unavailable');
      }
      ctx.drawImage(videoEl, 0, 0, w, h);
      this.hasCapturedFrame = true;
      this.capturedFrameMeta = {
        width: w,
        height: h,
        capturedAt: new Date().toISOString(),
        persisted: false,
        uploaded: false,
        ocrExecuted: false,
        provenance: 'local-memory-frame-not-ocrd',
      };
      return { ok: true, meta: this.capturedFrameMeta };
    } catch (err) {
      this.stop('error', { discard: true, canvasEl });
      return {
        ok: false,
        code: 'CAPTURE_ERROR',
        message: `Frame capture failed (${err?.message || 'error'}); camera tracks released.`,
      };
    }
  }

  discardFrame(canvasEl = null) {
    if (canvasEl) {
      try {
        const ctx = canvasEl.getContext?.('2d');
        if (ctx && typeof ctx.clearRect === 'function') {
          ctx.clearRect(0, 0, canvasEl.width || 0, canvasEl.height || 0);
        }
        canvasEl.width = 0;
        canvasEl.height = 0;
      } catch {
        // Best-effort canvas wipe
      }
    }
    this.hasCapturedFrame = false;
    this.capturedFrameMeta = null;
    return { ok: true, discarded: true };
  }

  stop(reason = 'user-stop', { discard = false, canvasEl = null } = {}) {
    let releasedTracks = 0;
    if (this.stream && typeof this.stream.getTracks === 'function') {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
          releasedTracks += 1;
        } catch {
          // Ignore individual track stop errors
        }
      }
    }
    this.stream = null;
    this.isActive = false;
    if (discard || reason === 'tab-exit' || reason === 'visibility-hidden' || reason === 'pagehide' || reason === 'error') {
      this.discardFrame(canvasEl);
    }
    return { ok: true, reason, releasedTracks, hasCapturedFrame: this.hasCapturedFrame };
  }
}
