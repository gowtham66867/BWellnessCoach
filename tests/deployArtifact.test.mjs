import './_cwd.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('deployment artifacts (Dockerfile & .gcloudignore) exist and exclude tests, secrets, and local data', () => {
  const dockerfile = fs.readFileSync('BWellnessCoach/Dockerfile', 'utf8');
  const gcloudignore = fs.readFileSync('BWellnessCoach/.gcloudignore', 'utf8');
  const deployDoc = fs.readFileSync('BWellnessCoach/DEPLOY_TEXMED_GCP.md', 'utf8');

  // Dockerfile must copy only runtime files, bind 0.0.0.0:8080, and run as non-root
  assert.match(dockerfile, /COPY package\.json server\.mjs \.\//);
  assert.match(dockerfile, /COPY public \.\/public/);
  assert.match(dockerfile, /COPY src \.\/src/);
  assert.match(dockerfile, /ENV HOST=0\.0\.0\.0/);
  assert.match(dockerfile, /ENV PORT=8080/);
  assert.match(dockerfile, /USER node/);
  assert.doesNotMatch(dockerfile, /^COPY\s+.*(?:tests|eval|\.env)/im);
  assert.doesNotMatch(dockerfile, /GEMINI_API_KEY\s*=/);

  // .gcloudignore must exclude tests, eval, scripts, certs, .env, logs, and docs
  for (const pattern of ['.env', '.local-certs/', '*.log', '*.md', 'tests/', 'eval/', 'scripts/', 'node_modules/']) {
    assert.ok(gcloudignore.includes(pattern), `Expected .gcloudignore to exclude ${pattern}`);
  }

  // Deploy guide covers Texmed.us, billing caveat, Free vs Paid Gemini privacy, and approvals
  assert.match(deployDoc, /Texmed\.us/i);
  assert.match(deployDoc, /billing account/i);
  assert.match(deployDoc, /Free Tier/i);
  assert.match(deployDoc, /Secret Manager/i);
});

test('runtime deployment inventory contains zero credentials, .env files, or browser data dumps', () => {
  const runtimeFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else runtimeFiles.push(full);
    }
  };
  walk('BWellnessCoach/public');
  walk('BWellnessCoach/src');
  runtimeFiles.push('BWellnessCoach/package.json', 'BWellnessCoach/server.mjs');

  for (const f of runtimeFiles) {
    assert.ok(!f.endsWith('.env') && !f.endsWith('.log'), `Forbidden runtime file: ${f}`);
    if (f.endsWith('.wav')) continue;
    const content = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(content, /AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}/, `Secret pattern in ${f}`);
  }
});

test('Firebase Spark static artifact (firebase.json) is valid, non-secret, and excludes docs/config', () => {
  const fb = JSON.parse(fs.readFileSync('BWellnessCoach-static-preview/firebase.json', 'utf8'));
  const sparkDoc = fs.readFileSync('BWellnessCoach-static-preview/DEPLOY_FIREBASE_SPARK.md', 'utf8');

  assert.equal(fb.hosting.public, '.');
  assert.ok(fb.hosting.ignore.includes('firebase.json'));
  assert.ok(fb.hosting.ignore.includes('DEPLOY_FIREBASE_SPARK.md'));
  assert.ok(!fs.existsSync('BWellnessCoach-static-preview/server.mjs'));
  assert.ok(!fs.existsSync('BWellnessCoach-static-preview/.env'));
  assert.match(sparkDoc, /Spark/);
  assert.match(sparkDoc, /App Check/);
});

test('public & install metadata clearly label unofficial prototype and disclaim official Lenskart endorsement', () => {
  for (const dir of ['BWellnessCoach/public', 'BWellnessCoach-static-preview']) {
    const html = fs.readFileSync(`${dir}/index.html`, 'utf8');
    const manifest = JSON.parse(fs.readFileSync(`${dir}/manifest.json`, 'utf8'));
    assert.match(html, /<title>.*Unofficial Track 01 Prototype<\/title>/);
    assert.match(html, /Unofficial prototype \(not an official Lenskart product or endorsement\)/);
    assert.doesNotMatch(html, /<title>B by Lenskart/i);
    assert.match(manifest.name, /Unofficial Track 01 Prototype.*not an official Lenskart product/i);
  }
});
