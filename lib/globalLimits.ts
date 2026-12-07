/**
 * Best-effort in-process global rate limits (single-instance deployment).
 * Resets on restart; meant to protect the API budget, not as a security boundary.
 */

function windowKey(name: string): string {
  // day-window in UTC
  return `${name}:${new Date().toISOString().slice(0, 10)}`;
}

const counters = new Map<string, number>();

/** Increment and return true if the named daily cap is still within limits. */
export function checkDailyCap(name: string, limit: number): boolean {
  const key = windowKey(name);
  const current = counters.get(key) ?? 0;
  if (current >= limit) return false;
  counters.set(key, current + 1);
  // opportunistic cleanup of stale day keys
  if (counters.size > 100) {
    const prefix = `${name}:`;
    for (const k of Array.from(counters.keys())) {
      if (k.startsWith(prefix) && k !== key) counters.delete(k);
    }
  }
  return true;
}

const ipCounters = new Map<string, number[]>();

/** Best-effort per-IP hourly limit. */
export function checkIpHourly(name: string, ip: string, limit: number): boolean {
  const key = `${name}:${ip}`;
  const now = Date.now();
  const cutoff = now - 60 * 60 * 1000;
  const times = (ipCounters.get(key) ?? []).filter((t) => t > cutoff);
  if (times.length >= limit) {
    ipCounters.set(key, times);
    return false;
  }
  times.push(now);
  ipCounters.set(key, times);
  return true;
}

export const TRY_TOMORROW =
  "That feature is at its daily limit right now — please try again tomorrow.";
