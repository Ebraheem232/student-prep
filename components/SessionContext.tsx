"use client";

import { createContext, useContext, useEffect, useState } from "react";

/**
 * ONE /api/me call per page load, shared by the navbar and every page.
 * Pages must not fetch /api/me themselves — useSession() instead.
 */

export interface SessionUser {
  userId: string;
  name: string | null;
  email: string | null;
}

interface SessionState {
  user: SessionUser | null;
  loading: boolean;
}

const SessionContext = createContext<SessionState>({
  user: null,
  loading: true,
});

// module-level promise: every mounted consumer awaits the same request
let inflight: Promise<SessionUser | null> | null = null;

function fetchMe(): Promise<SessionUser | null> {
  if (!inflight) {
    inflight = fetch("/api/me")
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        return {
          userId: data.userId as string,
          name: (data.name as string) ?? null,
          email: (data.email as string) ?? null,
        };
      })
      .catch(() => null)
      .finally(() => {
        // allow a later re-check after login/logout navigations
        setTimeout(() => (inflight = null), 0);
      });
  }
  return inflight;
}

/** Subscribers re-render when a refresh lands. */
const subscribers = new Set<(user: SessionUser | null) => void>();

function notify(user: SessionUser | null) {
  for (const fn of Array.from(subscribers)) fn(user);
}

/** Force a fresh /api/me on the next read (login/logout). */
export function invalidateSession() {
  inflight = null;
}

/**
 * Re-read /api/me NOW (after a successful sign-up or login) and push the
 * fresh user to every mounted consumer, so the navbar updates without a
 * full reload. Returns the fresh user.
 */
export async function refreshSession(): Promise<SessionUser | null> {
  inflight = null;
  const user = await fetchMe();
  notify(user);
  return user;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SessionState>({ user: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    fetchMe().then((user) => {
      if (!cancelled) setState({ user, loading: false });
    });
    // refreshSession() (after login/signup) pushes the fresh user here
    const onRefresh = (user: SessionUser | null) => {
      if (!cancelled) setState({ user, loading: false });
    };
    subscribers.add(onRefresh);
    return () => {
      cancelled = true;
      subscribers.delete(onRefresh);
    };
  }, []);

  return (
    <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}
