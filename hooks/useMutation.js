// hooks/useMutation.js
"use client";
import { useState, useCallback, useRef } from "react";

/** Turn any failed response into a message the admin can act on. */
function errorMessage(res, json) {
  if (res.status === 401) return "Your session has expired — sign in again";
  return json?.error || `Server error (${res.status})`;
}

/**
 * Mutation hook for POST / PUT / DELETE requests.
 * Returns { mutate, loading, error, lastError, reset }.
 * mutate() resolves to null on failure. `error` is React state, so it is still
 * stale right after `await mutate()` — read `lastError.current` there instead.
 *
 * Usage:
 *   const { mutate, loading, error } = useMutation();
 *   await mutate("/api/cards", "POST", payload);
 */
export default function useMutation() {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);
  const lastError             = useRef("");

  const mutate = useCallback(async (url, method = "POST", body = null) => {
    setLoading(true);
    setError(null);
    lastError.current = "";
    try {
      const options = {
        method,
        headers: { "Content-Type": "application/json" },
      };
      if (body !== null) options.body = JSON.stringify(body);

      const res = await fetch(url, options).catch(() => {
        throw new Error("Could not reach the server — check your connection");
      });
      const json = await res.json().catch(() => null); // timeouts can return HTML

      if (!res.ok || !json) throw new Error(errorMessage(res, json));
      return json.data;
    } catch (e) {
      lastError.current = e.message;
      setError(e.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => setError(null), []);

  return { mutate, loading, error, lastError, reset };
}
