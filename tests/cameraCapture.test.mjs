import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CameraFrameController } from '../src/core/cameraCapture.mjs';

function createMockStream(trackCount = 2) {
  const tracks = Array.from({ length: trackCount }, () => ({
    stopped: false,
    stop() {
      this.stopped = true;
    },
  }));
  return {
    tracks,
    getTracks() {
      return tracks;
    },
  };
}

function createMockCanvas({ throwOnDraw = false } = {}) {
  let cleared = false;
  let drawn = false;
  return {
    width: 0,
    height: 0,
    get cleared() {
      return cleared;
    },
    get drawn() {
      return drawn;
    },
    getContext(type) {
      if (type !== '2d') return null;
      return {
        drawImage() {
          if (throwOnDraw) throw new Error('canvas draw failed');
          drawn = true;
        },
        clearRect() {
          cleared = true;
        },
      };
    },
  };
}

test('CameraFrameController defaults OFF, blocks non-user start, and fails closed on insecure/denied permission', async () => {
  const ctrl = new CameraFrameController({
    mediaDevices: {
      async getUserMedia() {
        throw new Error('Should not be called without userInitiated');
      },
    },
    isSecureContext: true,
  });
  assert.equal(ctrl.isActive, false);

  const noUser = await ctrl.start({ userInitiated: false });
  assert.equal(noUser.ok, false);
  assert.equal(noUser.code, 'USER_ACTION_REQUIRED');

  const insecure = new CameraFrameController({ mediaDevices: {}, isSecureContext: false });
  const rInsecure = await insecure.start({ userInitiated: true });
  assert.equal(rInsecure.ok, false);
  assert.equal(rInsecure.code, 'INSECURE_OR_UNSUPPORTED');

  const denied = new CameraFrameController({
    mediaDevices: {
      async getUserMedia() {
        const e = new Error('Permission denied');
        e.name = 'NotAllowedError';
        throw e;
      },
    },
    isSecureContext: true,
  });
  const rDenied = await denied.start({ userInitiated: true });
  assert.equal(rDenied.ok, false);
  assert.equal(rDenied.code, 'NotAllowedError');
  assert.equal(denied.isActive, false);
});

test('CameraFrameController captures one-shot local frame (not OCRd/uploaded/stored) and wipes on discard & tab-exit', async () => {
  const stream = createMockStream(2);
  let requestedConstraints = null;
  const ctrl = new CameraFrameController({
    mediaDevices: {
      async getUserMedia(constraints) {
        requestedConstraints = constraints;
        return stream;
      },
    },
    isSecureContext: true,
  });

  const started = await ctrl.start({ userInitiated: true });
  assert.equal(started.ok, true);
  assert.equal(requestedConstraints.audio, false);
  assert.deepEqual(requestedConstraints.video, { facingMode: { ideal: 'environment' } });

  const canvas = createMockCanvas();
  const cap = ctrl.captureOneShotFrame({ videoWidth: 1920, videoHeight: 1080 }, canvas);
  assert.equal(cap.ok, true);
  assert.equal(canvas.drawn, true);
  assert.equal(cap.meta.width, 1280); // capped cleanly
  assert.equal(cap.meta.height, 720);
  assert.equal(cap.meta.persisted, false);
  assert.equal(cap.meta.uploaded, false);
  assert.equal(cap.meta.ocrExecuted, false);
  assert.equal(cap.meta.provenance, 'local-memory-frame-not-ocrd');

  // Discard wipes canvas and frame metadata
  ctrl.discardFrame(canvas);
  assert.equal(canvas.cleared, true);
  assert.equal(canvas.width, 0);
  assert.equal(ctrl.hasCapturedFrame, false);

  // Re-capture then tab-exit -> releases ALL tracks AND discards frame
  ctrl.captureOneShotFrame({ videoWidth: 640, videoHeight: 480 }, canvas);
  assert.equal(ctrl.hasCapturedFrame, true);
  const stopped = ctrl.stop('tab-exit', { canvasEl: canvas });
  assert.equal(stopped.releasedTracks, 2);
  assert.ok(stream.tracks.every((t) => t.stopped));
  assert.equal(ctrl.isActive, false);
  assert.equal(ctrl.hasCapturedFrame, false);
});

test('CameraFrameController fails closed and releases tracks on capture error', async () => {
  const stream = createMockStream(1);
  const ctrl = new CameraFrameController({
    mediaDevices: { async getUserMedia() { return stream; } },
    isSecureContext: true,
  });
  await ctrl.start({ userInitiated: true });
  const badCanvas = createMockCanvas({ throwOnDraw: true });
  const res = ctrl.captureOneShotFrame({ videoWidth: 640, videoHeight: 480 }, badCanvas);
  assert.equal(res.ok, false);
  assert.equal(res.code, 'CAPTURE_ERROR');
  assert.equal(stream.tracks[0].stopped, true);
  assert.equal(ctrl.isActive, false);
});

test('Camera capture UI, SW precache, and AI PM docs pack exist and are synced', () => {
  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="btn-camera-capture"/);
    assert.match(html, /id="btn-camera-discard"/);
    assert.match(html, /id="camera-frame-box"[^>]*hidden/);
    assert.match(html, /local-memory-frame-not-ocrd/);
  }
  const swPub = fs.readFileSync('BWellnessCoach/public/sw.js', 'utf8');
  const swPrev = fs.readFileSync('BWellnessCoach-static-preview/sw.js', 'utf8');
  assert.equal(swPub, swPrev);
  assert.match(swPub, /cameraCapture\.mjs/);

  for (const doc of [
    'BWellnessCoach/docs/01_JTBD_AND_HYPOTHESES.md',
    'BWellnessCoach/docs/02_AGENT_SPEC.md',
    'BWellnessCoach/docs/03_EVALS_AND_LAUNCH_GATE.md',
    'BWellnessCoach/docs/04_UNIT_ECONOMICS.md',
    'BWellnessCoach/docs/05_VISION_AND_ROADMAP.md',
  ]) {
    assert.ok(fs.existsSync(doc), `Missing PM doc ${doc}`);
  }
});
