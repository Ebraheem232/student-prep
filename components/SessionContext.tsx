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

/** Force a fresh /api/me on the next read (login/logout). */
export function invalidateSession() {
  inflight = null;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SessionState>({ user: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    fetchMe().then((user) => {
      if (!cancelled) setState({ user, loading: false });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}
