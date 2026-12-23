/**
 * Visible Cloud-Call Cost & Latency Log.
 *
 * Tracks every turn's execution route (on-device vs simulated cloud stub vs
 * offline fallback vs privacy-blocked), measured latency, estimated token
 * counts, and estimated USD cost. On-device turns always cost $0.00.
 */

// Illustrative placeholder rates for the simulated cloud stub ONLY.
// Clearly marked as estimated/simulated — no real cloud billing API is connected.
const STUB_INPUT_RATE_PER_1K = 0.00015;
const STUB_OUTPUT_RATE_PER_1K = 0.0006;

export function estimateTokens(text) {
  if (!text || typeof text !== 'string') return 0;
  return Math.max(1, Math.ceil(text.trim().length / 4));
}

export class CostLog {
  constructor(storageAdapter = null, storageKey = 'b_wellness_cost_log_v1') {
    this.storage = storageAdapter;
    this.storageKey = storageKey;
    this.records = this._load();
  }

  _load() {
    if (this.storage && typeof this.storage.getItem === 'function') {
      try {
        const raw = this.storage.getItem(this.storageKey);
        if (raw) return JSON.parse(raw);
      } catch {
        // Ignore corrupt storage
      }
    }
    return [];
  }

  _persist() {
    if (this.storage && typeof this.storage.setItem === 'function') {
      try {
        this.storage.setItem(this.storageKey, JSON.stringify(this.records));
      } catch {
        // Ignore quota errors
      }
    }
  }

  record({
    route,
    connectivity,
    language,
    latencyMs,
    inputText = '',
    outputText = '',
    reason = '',
    redactionsCount = 0,
    isStub = false,
  }) {
    const tokensIn = route === 'cloud-stub' ? estimateTokens(inputText) : 0;
    const tokensOut = route === 'cloud-stub' ? estimateTokens(outputText) : 0;
    const estimatedCostUsd =
      route === 'cloud-stub'
        ? Number(
            (
              (tokensIn / 1000) * STUB_INPUT_RATE_PER_1K +
              (tokensOut / 1000) * STUB_OUTPUT_RATE_PER_1K
            ).toFixed(6)
          )
        : 0;

    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      route, // 'on-device' | 'cloud-stub' | 'offline-fallback' | 'privacy-blocked'
      connectivity, // 'online' | 'offline'
      language,
      latencyMs: Number(Number(latencyMs || 0).toFixed(2)),
      tokensIn,
      tokensOut,
      estimatedCostUsd,
      costBasis: route === 'cloud-stub' ? 'simulated-estimate' : 'actual-local-zero',
      isStub: Boolean(isStub),
      reason,
      redactionsCount,
    };

    this.records.unshift(entry);
    if (this.records.length > 200) {
      this.records = this.records.slice(0, 200);
    }
    this._persist();
    return entry;
  }

  summary() {
    const totalTurns = this.records.length;
    const localTurns = this.records.filter(
      (r) => r.route === 'on-device' || r.route === 'offline-fallback' || r.route === 'privacy-blocked'
    ).length;
    const internetCalls = this.records.filter((r) => r.route === 'cloud-stub' || r.route === 'live-tool').length;
    const cloudStubTurns = this.records.filter((r) => r.route === 'cloud-stub').length;
    const totalEstimatedUsd = Number(
      this.records.reduce((acc, r) => acc + r.estimatedCostUsd, 0).toFixed(6)
    );
    const localLatencies = this.records
      .filter((r) => r.route !== 'cloud-stub' && r.route !== 'live-tool')
      .map((r) => r.latencyMs);
    const cloudLatencies = this.records
      .filter((r) => r.route === 'cloud-stub')
      .map((r) => r.latencyMs);

    const avg = (arr) =>
      arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : 0;

    return {
      totalTurns,
      localTurns,
      cloudStubTurns,
      internetCalls,
      localFirstPct: totalTurns ? Math.round((localTurns / totalTurns) * 100) : 100,
      totalEstimatedUsd,
      avgLocalLatencyMs: avg(localLatencies),
      avgCloudStubLatencyMs: avg(cloudLatencies),
      costDisclaimer:
        'On-device calls are $0.00. Cloud entries are simulated stub estimates (no live cloud API billed).',
    };
  }

  clear() {
    this.records = [];
    this._persist();
  }
}
