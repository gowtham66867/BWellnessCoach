/**
 * Locally testable backend hardening primitives for BWellnessCoach server.mjs.
 *
 * Designed for single-node local safety and mirrors patterns needed at scale
 * (at 1M+ users, the rate limiter moves to distributed Redis/edge WAF, while
 * concurrency bulkheads, timeouts, and security headers stay per-instance).
 */

import crypto from 'node:crypto';

/**
 * Bounded fixed-window per-key rate limiter.
 * Caps total tracked keys (`maxKeys`) to prevent memory-exhaustion DoS under
 * rotating IPs by evicting the oldest entry when full.
 */
export class BoundedRateLimiter {
  constructor({ windowMs = 60_000, maxRequests = 15, maxKeys = 10_000 } = {}) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.maxKeys = maxKeys;
    this.buckets = new Map();
  }

  check(key, now = Date.now()) {
    const k = String(key || 'unknown');
    const existing = this.buckets.get(k);

    if (!existing || now >= existing.resetAt) {
      if (!existing && this.buckets.size >= this.maxKeys) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) this.buckets.delete(oldestKey);
      }
      const next = { count: 1, resetAt: now + this.windowMs };
      this.buckets.set(k, next);
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        retryAfterSec: 0,
      };
    }

    if (existing.count >= this.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    existing.count += 1;
    // Refresh insertion order for LRU-style eviction
    this.buckets.delete(k);
    this.buckets.set(k, existing);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.count),
      retryAfterSec: 0,
    };
  }

  size() {
    return this.buckets.size;
  }
}

/**
 * Concurrency bulkhead to cap in-flight upstream calls per instance.
 */
export class ConcurrencyBulkhead {
  constructor({ maxInFlight = 8 } = {}) {
    this.maxInFlight = maxInFlight;
    this.inFlight = 0;
  }

  tryAcquire() {
    if (this.inFlight >= this.maxInFlight) return false;
    this.inFlight += 1;
    return true;
  }

  release() {
    this.inFlight = Math.max(0, this.inFlight - 1);
  }
}

export function generateRequestId() {
  return crypto.randomBytes(8).toString('hex');
}

/**
 * Baseline HTTP security headers for static PWA + API responses.
 */
export function buildSecurityHeaders({ requestId, isApi = false } = {}) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=()',
    'X-Request-Id': requestId || generateRequestId(),
  };
  if (!isApi) {
    headers['Content-Security-Policy'] =
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' data: https://geocoding-api.open-meteo.com https://api.open-meteo.com https://air-quality-api.open-meteo.com https://en.wikipedia.org; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
  }
  return headers;
}
