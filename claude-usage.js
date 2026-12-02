/**
 * Read Claude Pro/Max rate-limit usage from the same endpoint the Claude Code
 * `/usage` panel uses. The request is read-only: it never spends tokens, and
 * the stored OAuth grant is only ever sent to api.anthropic.com.
 */

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
const OAUTH_BETA = 'oauth-2025-04-20';
const REQUEST_TIMEOUT_MS = 15_000;

export class UsageError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'UsageError';
    this.code = code;
  }
}

/**
 * An expired grant answers 401, sometimes 403 with an authentication message.
 * Everything else is an outage the next poll can recover from.
 */
export function usageFailureCode(status, message) {
  if (status === 401) return 'expired';
  if (/token[_ ]?expired|invalid_grant|authentication|unauthori[sz]ed/i.test(String(message ?? ''))) {
    return 'expired';
  }
  return 'unavailable';
}

/** The endpoint returns ISO timestamps; the UI works in epoch seconds. */
export function parseResetsAt(value) {
  if (typeof value !== 'string' || value === '') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

function remainingPercent(utilization) {
  return Math.max(0, Math.min(100, 100 - utilization));
}

/**
 * Turn the usage payload into the badge's window list. Buckets the account
 * does not have (scoped Opus/Sonnet windows) are simply absent.
 */
export function normalizeUsage(payload) {
  const windows = [];
  const add = (id, label, durationMinutes) => {
    const bucket = payload?.[id];
    if (bucket === null || typeof bucket !== 'object') return;
    const utilization = bucket.utilization;
    if (typeof utilization !== 'number' || !Number.isFinite(utilization)) return;
    windows.push({
      id,
      label,
      durationMinutes,
      remainingPercent: remainingPercent(utilization),
      resetsAt: parseResetsAt(bucket.resets_at),
    });
  };
  add('five_hour', '5-hour', 300);
  add('seven_day', 'Weekly', 10080);
  add('seven_day_opus', 'Opus', 10080);
  add('seven_day_sonnet', 'Sonnet', 10080);
  return {
    status: 'ready',
    buckets: windows.length ? [{ id: 'claude', name: 'Claude', windows }] : [],
    fetchedAt: Date.now(),
  };
}

export async function readUsage(grant, { signal, fetchImpl = fetch } = {}) {
  if (grant === null || typeof grant !== 'object') return { status: 'signed-out', buckets: [] };
  if (grant.type !== 'oauth' || typeof grant.access !== 'string' || grant.access === '') {
    return { status: 'signed-out', buckets: [] };
  }
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
  let response;
  try {
    response = await fetchImpl(USAGE_URL, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${grant.access}`,
        'anthropic-beta': OAUTH_BETA,
        'anthropic-version': '2023-06-01',
        accept: 'application/json',
      },
      signal: combined,
    });
  } catch (error) {
    throw new UsageError('unavailable', `Claude usage request failed: ${error?.message ?? error}`);
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new UsageError(usageFailureCode(response.status, body), `Claude usage returned HTTP ${response.status}`);
  }
  let payload;
  try {
    payload = await response.json();
  } catch (error) {
    throw new UsageError('unavailable', `Claude usage returned invalid JSON: ${error?.message ?? error}`);
  }
  return normalizeUsage(payload);
}

/**
 * One cached read per minute, coalesced so several windows share a request.
 * A failed read is not cached; the next poll or click retries.
 */
export function usageReader(credentials, { signal, fetchImpl = fetch } = {}) {
  let cached;
  let pending;
  return async (force = false) => {
    const record = await credentials.readRecord('llm-pi-ai/anthropic');
    if (record?.kind !== 'grant') {
      cached = undefined;
      return { status: 'signed-out', buckets: [] };
    }
    if (!force && cached !== undefined && Date.now() - cached.fetchedAt < 60_000) return cached;
    if (pending) return pending;
    pending = readUsage(record.payload, { signal, fetchImpl })
      .then((result) => {
        cached = result;
        return result;
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };
}
