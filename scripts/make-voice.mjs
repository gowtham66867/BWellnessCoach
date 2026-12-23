/**
 * Records the app's fixed lines once and bundles them as audio.
 *   npm run voice              Sarvam Bulbul (asks for a Sarvam API key; it is never saved)
 *   VOICE_PROVIDER=google npm run voice    Google Gemini instead
 *   npm run voice -- 20        only the first 20 missing lines
 * Safe to stop and run again: finished clips are kept.
 * Only these fixed, generic lines are sent. No user data is ever sent.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { collectVoiceLines } from './voice-lines.mjs';

const DIR = fileURLToPath(new URL('../public/assets/voice/', import.meta.url));
const FILE = path.join(DIR, 'manifest.json');
const PROVIDER = (process.env.VOICE_PROVIDER || 'sarvam').toLowerCase();
const SARVAM = PROVIDER === 'sarvam';
const MODEL = SARVAM ? process.env.SARVAM_TTS_MODEL || 'bulbul:v3' : process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
// Fola is the voice of the Environment eye-break clip, so Google recordings default to it.
const VOICE = SARVAM ? process.env.SARVAM_SPEAKER || 'priya' : process.env.GEMINI_TTS_VOICE || 'Fola';
const LABEL = SARVAM ? 'Sarvam' : 'Google Gemini';
const STYLE = 'Warm, calm and natural, like a kind wellness coach speaking softly to a friend. Relaxed pace.';
const API = 'https://generativelanguage.googleapis.com/v1beta';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function askKey() {
  const env = SARVAM ? process.env.SARVAM_API_KEY : process.env.GEMINI_API_KEY;
  if (env) return Promise.resolve(env.trim());
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(`Paste your ${LABEL} API key (hidden), then press Enter: `, (k) => { rl.close(); console.log(''); resolve(k.trim()); });
    rl._writeToOutput = () => {};
  });
}

function findAudio(node) {
  if (!node || typeof node !== 'object') return null;
  if (typeof node.data === 'string' && node.data.length > 2000) return { data: node.data, mime: node.mimeType || node.mime_type || '' };
  for (const v of Object.values(node)) { const hit = findAudio(v); if (hit) return hit; }
  return null;
}

export function toWav({ data, mime }) {
  const raw = Buffer.from(data, 'base64');
  if (raw.subarray(0, 4).toString('ascii') === 'RIFF') return raw;
  const rate = Number((mime.match(/rate=(\d+)/) || [])[1] || 24000);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + raw.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(raw.length, 40);
  return Buffer.concat([h, raw]);
}

const REQUESTS = [
  (text) => [`${API}/interactions`, {
    model: MODEL,
    input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice: VOICE }] },
  }],
  (text) => [`${API}/models/${MODEL}:generateContent`, {
    contents: [{ parts: [{ text }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
  }],
];
let form = 0;

async function speakSarvam(text, lang, key) {
  for (let tries = 0; tries < 6; tries += 1) {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': key },
      body: JSON.stringify({
        text,
        // Romanized Hinglish reads more naturally with the Indian English setting.
        language_code: lang === 'hi' ? 'hi-IN' : 'en-IN',
        speaker: VOICE,
        model: MODEL,
        pace: 0.95,
        speech_sample_rate: 24000,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.audios?.[0]) return Buffer.from(json.audios.join(''), 'base64');
    const msg = String(json?.error?.message || json?.detail || json?.message || `HTTP ${res.status}`).replaceAll(key, '***');
    if (res.status === 401 || res.status === 403) throw new Error(`Key problem: ${msg}`);
    if (res.status === 402) throw new Error('NO_CREDITS');
    if (res.status === 400 || res.status === 422) throw new Error(`Sarvam refused the request: ${msg}`);
    if (res.status === 429) { process.stdout.write(' (waiting 10s for the rate limit)'); await wait(10000); continue; }
    if (tries >= 3) throw new Error(msg);
    await wait(2000);
  }
  throw new Error('Too many retries');
}

async function speak(text, key) {
  for (let tries = 0; tries < 6; tries += 1) {
    const [url, body] = REQUESTS[form](text);
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      const audio = findAudio(json);
      if (audio) return toWav(audio);
    }
    const msg = String(json?.error?.message || `HTTP ${res.status}`).replaceAll(key, '***');
    if (res.status === 401 || res.status === 403 || /API key/i.test(msg)) throw new Error(`Key problem: ${msg}`);
    if (res.status === 400 && /voice/i.test(msg)) throw new Error(`Google did not accept the voice "${VOICE}": ${msg}. Try GEMINI_TTS_VOICE=Sulafat (warm female) instead.`);
    if (res.status === 429) {
      if (/per ?day|daily/i.test(JSON.stringify(json))) throw new Error('DAILY_LIMIT');
      const s = Number((JSON.stringify(json).match(/"retryDelay":\s*"(\d+)/) || [])[1] || 25);
      process.stdout.write(` (waiting ${s}s for the rate limit)`);
      await wait((s + 1) * 1000);
      continue;
    }
    if (form === 0) { form = 1; continue; }
    if (tries >= 3) throw new Error(msg);
    await wait(2000);
  }
  throw new Error('Too many retries');
}

async function main() {
  const lines = await collectVoiceLines();
  const manifest = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const todo = lines.filter((l) => !manifest.clips[l.key]).slice(0, Number(process.argv[2]) || Infinity);
  console.log(`${lines.length} lines in total, ${todo.length} to record with ${LABEL} ${MODEL} (${VOICE}).`);
  if (!todo.length) return;
  const key = (await askKey()).replace(/^['"\s]+|['"\s]+$/g, '').replace(/[^\x21-\x7e]/g, '');
  if (!key) { console.log('No key given. Nothing recorded.'); process.exitCode = 1; return; }
  // Shows only the length and the first 3 characters, so a wrong paste is easy to spot.
  console.log(`Key received: ${key.length} characters, starting "${key.slice(0, 3)}".`);
  let n = 0;
  try {
    for (const l of todo) {
      process.stdout.write(`[${n + 1}/${todo.length}] ${l.text.slice(0, 60)}`);
      const wav = path.join(DIR, `${l.key}.wav`);
      fs.writeFileSync(wav, SARVAM ? await speakSarvam(l.text, l.lang, key) : await speak(l.text, key));
      let file = `${l.key}.wav`;
      try {
        execFileSync('afconvert', [wav, path.join(DIR, `${l.key}.m4a`), '-f', 'm4af', '-d', 'aac', '-b', '48000'], { stdio: 'ignore' });
        fs.unlinkSync(wav);
        file = `${l.key}.m4a`;
      } catch { /* not on a Mac: keep the WAV */ }
      manifest.provider = LABEL;
      manifest.model = MODEL;
      manifest.voice = VOICE;
      manifest.clips[l.key] = { file, lang: l.lang, text: l.text };
      fs.writeFileSync(FILE, JSON.stringify(manifest, null, 1));
      n += 1;
      console.log('  ok');
    }
  } catch (err) {
    console.log(
      err.message === 'DAILY_LIMIT' ? '\nGoogle’s free daily limit is reached. Finished clips are saved; other lines use the phone voice.'
        : err.message === 'NO_CREDITS' ? '\nSarvam credits ran out (HTTP 402). Finished clips are saved; other lines use the phone voice.'
        : `\nStopped: ${err.message}`
    );
    if (/Key problem/.test(err.message)) {
      console.log('Sarvam did not accept that key. Copy the full API key again from dashboard.sarvam.ai (API Keys), not the key name or ID.');
    }
    process.exitCode = 1;
  }
  console.log(`${n} new clips. ${Object.keys(manifest.clips).length} of ${lines.length} lines now use the ${LABEL} voice.`);
  execFileSync('bash', [fileURLToPath(new URL('./sync-preview.sh', import.meta.url))], { stdio: 'inherit' });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
