"use client";

import { useEffect, useState } from "react";

/**
 * Tiny module-level GET cache so return visits render instantly and
 * refresh quietly in the background (no spinner).
 *
 * - useCached(key, url): returns [data, loading] — cached data first,
 *   then a background refresh updates it.
 * - invalidateCache(prefix?): clears everything (or one key) after
 *   Regenerate / Mark done / Reschedule / Save profile / logout.
 */

interface CacheEntry<T = unknown> {
  data: T | null;
  promise: Promise<T | null> | null;
  listeners: Set<(data: T | null) => void>;
}

const cache = new Map<string, CacheEntry>();

/** Clear the whole cache (or entries whose key starts with prefix). */
export function invalidateCache(prefix?: string) {
  for (const key of Array.from(cache.keys())) {
    if (!prefix || key.startsWith(prefix)) {
      const entry = cache.get(key)!;
      // let listeners re-fetch on their next mount
      entry.data = null;
      entry.promise = null;
      entry.listeners.clear();
      cache.delete(key);
    }
  }
}

function getEntry<T>(key: string): CacheEntry<T> {
  let entry = cache.get(key) as CacheEntry<T> | undefined;
  if (!entry) {
    entry = { data: null, promise: null, listeners: new Set() };
    cache.set(key, entry as CacheEntry);
  }
  return entry;
}

/**
 * Read-through cache hook. First mount: fetch (loading=true).
 * Return visit with cached data: data immediately, loading=false,
 * background refresh swaps in newer data silently.
 * An empty url skips fetching (session not ready yet).
 */
export function useCached<T>(key: string, url: string): { data: T | null; loading: boolean } {
  // useState initializer reads the cache synchronously -> instant render
  const [state, setState] = useState<T | null>(() => {
    const entry = cache.get(key) as CacheEntry<T> | undefined;
    return entry?.data ?? null;
  });
  const [loading, setLoading] = useState(state === null);

  useEffect(() => {
    let cancelled = false;
    const entry = getEntry<T>(key);

    const deliver = (data: T | null) => {
      if (cancelled) return;
      setState(data);
      setLoading(false);
      for (const fn of Array.from(entry.listeners)) fn(data);
    };

    // cached: return it instantly, refresh in the background
    if (entry.data !== null) {
      setState(entry.data);
      setLoading(false);
    }

    if (url === "") {
      setLoading(false);
      return () => {
        cancelled = true;
        entry.listeners.delete(deliver);
      };
    }

    if (!entry.promise) {
      entry.promise = fetch(url)
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as T;
        })
        .catch(() => null)
        .then((data) => {
          if (data !== null) entry.data = data;
          entry.promise = null;
          return entry.data;
        });
    }
    entry.promise.then(deliver);

    entry.listeners.add(deliver);
    return () => {
      cancelled = true;
      entry.listeners.delete(deliver);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, url]);

  return { data: state, loading };
}
