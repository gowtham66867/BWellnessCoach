/**
 * Zero-dependency hardened server for B Wellness Coach (Track 01).
 *
 * Local hardening implemented & unit-tested:
 * - Bounded per-IP rate limiting on POST /api/tts/demo (429 + Retry-After)
 * - Concurrency bulkhead on upstream TTS calls (503 OVERLOADED)
 * - Strict JSON Content-Type (415) & exact byte-length body cap (413)
 * - Upstream AbortController timeout (504 UPSTREAM_TIMEOUT)
 * - Health/readiness probes (/healthz, /readyz) without leaking secrets
 * - Baseline security headers (CSP, X-Frame-Options, Referrer-Policy, X-Request-Id)
 */

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  synthesizeAllowlistedDemoSpeech,
  synthesizeOptInSpeech,
  DEMO_TTS_ALLOWLIST,
  ALLOWED_VOICES,
} from './src/server/geminiTtsAdapter.mjs';
import {
  synthesizeSarvamDemoSpeech,
  generateSarvamDemoText,
  SARVAM_DEMO_PHRASES,
  SARVAM_DEMO_PROMPTS,
} from './src/server/sarvamAdapter.mjs';
import {
  BoundedRateLimiter,
  ConcurrencyBulkhead,
  buildSecurityHeaders,
  generateRequestId,
} from './src/server/hardening.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PUBLIC_DIR = path.join(__dirname, 'public');
export const SRC_CORE_DIR = path.join(__dirname, 'src', 'core');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.gz': 'application/gzip',
};

function getLanIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

export function resolveSafePath(urlPath) {
  let clean;
  try {
    clean = decodeURIComponent(String(urlPath || '/').split('?')[0]);
  } catch {
    return null;
  }
  if (clean === '/' || clean === '') {
    return path.join(PUBLIC_DIR, 'index.html');
  }
  if (clean.startsWith('/src/core/')) {
    const rel = clean.slice('/src/core/'.length);
    const full = path.resolve(SRC_CORE_DIR, rel);
    if (full.startsWith(SRC_CORE_DIR + path.sep)) return full;
    return null;
  }
  const full = path.resolve(PUBLIC_DIR, clean.replace(/^\/+/, ''));
  if (full.startsWith(PUBLIC_DIR + path.sep)) return full;
  return null;
}

function readJsonBody(req, maxBytes = 4096) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        settled = true;
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function clientKey(req) {
  return req?.socket?.remoteAddress || 'local';
}

function isLoopbackAddress(addr) {
  const s = String(addr || '');
  return s === '127.0.0.1' || s === '::1' || s === '::ffff:127.0.0.1' || s === 'local';
}

export function createRequestHandler({
  ttsFetchImpl,
  rateLimiter = new BoundedRateLimiter({ windowMs: 60_000, maxRequests: 15, maxKeys: 10_000 }),
  bulkhead = new ConcurrencyBulkhead({ maxInFlight: 8 }),
  ttsTimeoutMs = 8000,
  maxBodyBytes = 4096,
} = {}) {
  const startedAt = Date.now();

  return async function requestHandler(req, res) {
    const requestId = generateRequestId();
    const urlPath = String(req.url || '/').split('?')[0];

    // Observability: liveness & readiness probes (never expose secrets)
    if ((urlPath === '/healthz' || urlPath === '/readyz') && req.method === 'GET') {
      const secHeaders = buildSecurityHeaders({ requestId, isApi: true });
      res.writeHead(200, {
        ...secHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          status: 'ok',
          probe: urlPath.slice(1),
          uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
          inFlightTts: bulkhead.inFlight,
          maxInFlightTts: bulkhead.maxInFlight,
          rateLimitBuckets: rateLimiter.size(),
          ttsConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
        })
      );
      return;
    }

    // Fail-closed Gemini TTS allowlist metadata (never exposes API keys)
    if (urlPath === '/api/tts/demo' && req.method === 'GET') {
      const secHeaders = buildSecurityHeaders({ requestId, isApi: true });
      res.writeHead(200, {
        ...secHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
          cloudVoiceDefault: false,
          allowlist: Object.values(DEMO_TTS_ALLOWLIST),
          allowedVoices: ALLOWED_VOICES,
          policy:
            'Fail-closed: only hard-coded fictional nonpersonal demo IDs are allowed; arbitrary user text is rejected.',
        })
      );
      return;
    }

    // Sarvam status (disabled by default; never exposes keys)
    if (urlPath === '/api/sarvam/status' && req.method === 'GET') {
      const secHeaders = buildSecurityHeaders({ requestId, isApi: true });
      res.writeHead(200, {
        ...secHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          enabledByFlag: process.env.SARVAM_ENABLE_DEMO === 'true',
          configured: Boolean((process.env.SARVAM_API_KEY || '').trim()),
          loopbackOrTokenRequired: true,
          phrases: Object.values(SARVAM_DEMO_PHRASES),
          prompts: Object.values(SARVAM_DEMO_PROMPTS),
        })
      );
      return;
    }

    // Fail-closed Sarvam TTS & LLM demo routes (loopback/token-gated, disabled by default)
    if ((urlPath === '/api/sarvam/tts/demo' || urlPath === '/api/sarvam/llm/demo') && req.method === 'POST') {
      const secHeaders = buildSecurityHeaders({ requestId, isApi: true });
      const expectedToken = String(process.env.SARVAM_LOCAL_TOKEN || '').trim();
      const providedToken = String(req.headers?.['x-sarvam-demo-token'] || '').trim();
      const authorizedLocal =
        isLoopbackAddress(req?.socket?.remoteAddress) ||
        (expectedToken.length > 0 && providedToken === expectedToken);

      if (!authorizedLocal) {
        res.writeHead(403, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            code: 'PUBLIC_ENDPOINT_DISABLED',
            error: 'Sarvam demo endpoint is restricted to loopback or authorized local token.',
          })
        );
        return;
      }

      const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
      if (contentType && !contentType.includes('application/json')) {
        res.writeHead(415, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE', error: 'Content-Type must be application/json.' }));
        return;
      }

      const rl = rateLimiter.check(clientKey(req));
      if (!rl.allowed) {
        res.writeHead(429, {
          ...secHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(rl.retryAfterSec),
        });
        res.end(JSON.stringify({ ok: false, code: 'RATE_LIMITED', error: 'Too many Sarvam demo requests.' }));
        return;
      }

      let body;
      try {
        body = await readJsonBody(req, maxBodyBytes);
      } catch (err) {
        const status = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        res.writeHead(status, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, code: err.message, error: 'Invalid or oversized JSON body.' }));
        return;
      }

      if (!bulkhead.tryAcquire()) {
        res.writeHead(503, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, code: 'OVERLOADED', error: 'Concurrency limit reached; using local fallback.' }));
        return;
      }

      let result;
      try {
        result =
          urlPath === '/api/sarvam/tts/demo'
            ? await synthesizeSarvamDemoSpeech({
                phraseId: body?.phraseId,
                arbitraryText: body?.text,
                sarvamConsent: body?.sarvamConsent === true,
                timeoutMs: ttsTimeoutMs,
                fetchImpl: ttsFetchImpl || globalThis.fetch,
              })
            : await generateSarvamDemoText({
                promptId: body?.promptId,
                arbitraryText: body?.text,
                sarvamConsent: body?.sarvamConsent === true,
                timeoutMs: ttsTimeoutMs,
                fetchImpl: ttsFetchImpl || globalThis.fetch,
              });
      } finally {
        bulkhead.release();
      }

      if (!result.ok) {
        res.writeHead(result.status || 403, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, code: result.code, error: result.error, fallbackText: result.fallbackText }));
        return;
      }

      if (urlPath === '/api/sarvam/tts/demo') {
        res.writeHead(200, {
          ...secHeaders,
          'Content-Type': 'audio/wav',
          'Cache-Control': 'no-store',
          'X-Audio-Provenance': result.provenance,
        });
        res.end(result.wavBuffer);
      } else {
        res.writeHead(200, {
          ...secHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ ok: true, model: result.model, text: result.text, provenance: result.provenance }));
      }
      return;
    }

    // Fail-closed Gemini TTS synthesis endpoint (allowlisted fictional demo IDs ONLY, or opt-in /api/tts/speak)
    if ((urlPath === '/api/tts/demo' || urlPath === '/api/tts/speak') && req.method === 'POST') {
      const secHeaders = buildSecurityHeaders({ requestId, isApi: true });

      // This route speaks free text (coach replies), so it never works on a public host.
      if (urlPath === '/api/tts/speak' && !isLoopbackAddress(clientKey(req))) {
        res.writeHead(403, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            code: 'PUBLIC_ENDPOINT_DISABLED',
            error: 'Free-text cloud voice only works on this computer (loopback).',
          })
        );
        return;
      }

      const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
      if (contentType && !contentType.includes('application/json')) {
        res.writeHead(415, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            code: 'UNSUPPORTED_MEDIA_TYPE',
            error: 'Content-Type must be application/json.',
          })
        );
        return;
      }

      const rl = rateLimiter.check(clientKey(req));
      if (!rl.allowed) {
        res.writeHead(429, {
          ...secHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(rl.retryAfterSec),
        });
        res.end(
          JSON.stringify({
            ok: false,
            code: 'RATE_LIMITED',
            error: 'Too many demo TTS requests. Please retry later or use local voice.',
          })
        );
        return;
      }

      let body;
      try {
        body = await readJsonBody(req, maxBodyBytes);
      } catch (err) {
        const status = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        res.writeHead(status, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            code: err.message,
            error: status === 413 ? 'Request body exceeds maximum allowed size.' : 'Invalid JSON request body.',
          })
        );
        return;
      }

      if (!bulkhead.tryAcquire()) {
        res.writeHead(503, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            code: 'OVERLOADED',
            error: 'Server TTS concurrency limit reached. Falling back to local voice.',
          })
        );
        return;
      }

      let result;
      try {
        result =
          urlPath === '/api/tts/speak'
            ? await synthesizeOptInSpeech({
                text: body?.text,
                voiceName: body?.voiceName || 'Fola',
                cloudVoiceConsent: body?.cloudVoiceConsent === true,
                timeoutMs: ttsTimeoutMs,
                fetchImpl: ttsFetchImpl || globalThis.fetch,
              })
            : await synthesizeAllowlistedDemoSpeech({
                demoId: body?.demoId,
                arbitraryText: body?.text,
                voiceName: body?.voiceName || 'Fola',
                cloudVoiceConsent: body?.cloudVoiceConsent === true,
                timeoutMs: ttsTimeoutMs,
                fetchImpl: ttsFetchImpl || globalThis.fetch,
              });
      } finally {
        bulkhead.release();
      }

      if (!result.ok) {
        res.writeHead(result.status || 403, { ...secHeaders, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, code: result.code, error: result.error }));
        return;
      }

      res.writeHead(200, {
        ...secHeaders,
        'Content-Type': 'audio/wav',
        'Cache-Control': 'no-store',
        'X-Audio-Provenance': result.provenance,
      });
      res.end(result.wavBuffer);
      return;
    }

    const secHeaders = buildSecurityHeaders({ requestId, isApi: false });

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...secHeaders, 'Content-Type': 'text/plain' });
      res.end('Method Not Allowed');
      return;
    }

    const filePath = resolveSafePath(urlPath);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { ...secHeaders, 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      ...secHeaders,
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  };
}

export const requestHandler = createRequestHandler();

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = process.argv.slice(2);
  const portIdx = args.indexOf('--port');
  const certIdx = args.indexOf('--tls-cert');
  const keyIdx = args.indexOf('--tls-key');

  const PORT = portIdx >= 0 ? Number(args[portIdx + 1]) : Number(process.env.PORT || 8443);
  const HOST = process.env.HOST || '127.0.0.1';

  let server;
  let proto = 'http';

  if (certIdx >= 0 && keyIdx >= 0) {
    const cert = fs.readFileSync(args[certIdx + 1]);
    const key = fs.readFileSync(args[keyIdx + 1]);
    server = https.createServer({ cert, key }, requestHandler);
    proto = 'https';
  } else {
    server = http.createServer(requestHandler);
  }

  server.listen(PORT, HOST, () => {
    console.log(`B Wellness Coach (Track 01) listening on ${proto}://${HOST}:${PORT}`);
    if (HOST === '0.0.0.0') {
      const ips = getLanIPs();
      for (const ip of ips) {
        console.log(`  LAN interface: ${proto}://${ip}:${PORT}`);
      }
    }
  });
}
