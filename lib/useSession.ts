"use client";

import { useEffect, useState } from "react";

/**
 * Page guard: asks GET /api/me; 401 means redirect to /login.
 * Returns the session user (id kept for API-free logic like calendar
 * exports) or null while loading.
 */
export function useRequireSession() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetch("/api/me")
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login";
          return null;
        }
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (data?.userId) {
          setUserId(data.userId);
          setUserName(data.name?.split(" ")[0] ?? null);
          try {
            // keep the greeting source in sync with the server session
            if (data.name) window.localStorage.setItem("student-prep:userName", data.name.split(" ")[0]);
          } catch {
            // localStorage unavailable
          }
        }
      })
      .catch(() => {
        // network error: treat as logged out on next interaction
      })
      .finally(() => setReady(true));
  }, []);

  return { userId, userName, ready };
}
