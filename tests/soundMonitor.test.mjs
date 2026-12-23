import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  classifyRelativeRms,
  buildSubjectiveSoundNote,
  RelativeSoundController,
} from '../src/core/soundMonitor.mjs';

test('classifyRelativeRms surfaces uncalibrated relative level with zero dB SPL or health claims', () => {
  const quiet = classifyRelativeRms(0.005);
  assert.equal(quiet.calibratedDbSpl, false);
  assert.equal(quiet.healthClaim, 'none');
  assert.equal(quiet.recorded, false);
  assert.equal(quiet.transmitted, false);
  assert.match(quiet.uncertaintyNote, /not dB SPL/i);

  const loud = classifyRelativeRms(0.35);
  assert.match(loud.band, /Loud/i);
  assert.equal(loud.calibratedDbSpl, false);
});

test('RelativeSoundController defaults OFF, blocks non-user start, samples locally, and releases tracks on stop', async () => {
  let trackStopped = false;
  let ctxClosed = false;
  class MockAudioContext {
    createMediaStreamSource() {
      return { connect() {} };
    }
    createAnalyser() {
      return {
        fftSize: 8,
        getFloatTimeDomainData(arr) {
          arr.fill(0.25);
        },
      };
    }
    close() {
      ctxClosed = true;
    }
  }
  const ctrl = new RelativeSoundController({
    mediaDevices: {
      async getUserMedia(c) {
        assert.equal(c.audio, true);
        assert.equal(c.video, false);
        return { getTracks: () => [{ stop: () => { trackStopped = true; } }] };
      },
    },
    isSecureContext: true,
    AudioContextCtor: MockAudioContext,
  });

  const noUser = await ctrl.start({ userInitiated: false });
  assert.equal(noUser.ok, false);
  assert.equal(noUser.code, 'USER_ACTION_REQUIRED');

  const started = await ctrl.start({ userInitiated: true });
  assert.equal(started.ok, true);
  assert.equal(started.recorded, false);
  assert.equal(started.transmitted, false);
  assert.equal(started.calibratedDbSpl, false);

  const sample = ctrl.sample();
  assert.ok(sample.relativeScore > 0);
  assert.equal(sample.calibratedDbSpl, false);

  const stopped = ctrl.stop('tab-exit');
  assert.equal(stopped.releasedTracks, 1);
  assert.equal(trackStopped, true);
  assert.equal(ctxClosed, true);
  assert.equal(ctrl.isActive, false);
});

test('Subjective sound note works without mic and UI/SW are synced across builds', () => {
  const res = buildSubjectiveSoundNote({ level: 'Loud (traffic/crowd)', note: 'Evening bus stop', actionId: 'mute-in-noise' });
  assert.equal(res.ok, true);
  assert.equal(res.entry.calibratedDbSpl, false);
  assert.equal(res.entry.healthClaim, 'none');
  assert.match(res.entry.chosenAction, /Mute open-ear voice/i);

  for (const htmlPath of ['BWellnessCoach/public/index.html', 'BWellnessCoach-static-preview/index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="btn-sound-check"/);
    assert.match(html, /id="sound-subjective-form"/);
    assert.match(html, /not calibrated dB SPL/i);
  }
  const swPub = fs.readFileSync('BWellnessCoach/public/sw.js', 'utf8');
  const swPrev = fs.readFileSync('BWellnessCoach-static-preview/sw.js', 'utf8');
  assert.equal(swPub, swPrev);
  assert.match(swPub, /soundMonitor\.mjs/);
});

test('RelativeSoundController handles permission denial, ignored/pending prompt, and late-grant cancellation race', async () => {
  // 1. Permission denied (NotAllowedError)
  const deniedCtrl = new RelativeSoundController({
    mediaDevices: {
      async getUserMedia() {
        const e = new Error('Permission denied');
        e.name = 'NotAllowedError';
        throw e;
      },
    },
    isSecureContext: true,
    AudioContextCtor: class {},
  });
  const rDenied = await deniedCtrl.start({ userInitiated: true });
  assert.equal(rDenied.ok, false);
  assert.equal(rDenied.code, 'NotAllowedError');
  assert.equal(deniedCtrl.isActive, false);
  assert.equal(deniedCtrl.isPending, false);

  // 2. Ignored/pending prompt -> cancelled via stop() -> late grant arrives and ALL late tracks are stopped
  let resolvePrompt;
  let audioCtxConstructed = 0;
  const lateTracks = [
    { stopped: false, stop() { this.stopped = true; } },
    { stopped: false, stop() { this.stopped = true; } },
  ];
  const raceCtrl = new RelativeSoundController({
    mediaDevices: {
      getUserMedia() {
        return new Promise((resolve) => {
          resolvePrompt = resolve;
        });
      },
    },
    isSecureContext: true,
    AudioContextCtor: class {
      constructor() {
        audioCtxConstructed += 1;
      }
    },
  });

  const startPromise = raceCtrl.start({ userInitiated: true });
  assert.equal(raceCtrl.isPending, true);
  assert.equal(raceCtrl.isActive, false);

  // Duplicate start while pending is rejected cleanly
  const dup = await raceCtrl.start({ userInitiated: true });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, 'PERMISSION_PENDING');

  // User cancels or exits tab while prompt is still ignored/pending
  const cancelRes = raceCtrl.stop('tab-exit');
  assert.equal(cancelRes.cancelledPending, true);
  assert.match(cancelRes.scopeNote, /this tab's audio track/i);
  assert.equal(raceCtrl.isPending, false);

  // Browser permission prompt is granted late after cancellation
  resolvePrompt({ getTracks: () => lateTracks });
  const lateRes = await startPromise;
  assert.equal(lateRes.ok, false);
  assert.equal(lateRes.code, 'CANCELLED_WHILE_PENDING');
  assert.equal(lateRes.releasedLateTracks, 2);
  assert.ok(lateTracks.every((t) => t.stopped === true));
  assert.equal(audioCtxConstructed, 0);
  assert.equal(raceCtrl.isActive, false);
});
