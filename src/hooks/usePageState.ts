// src/hooks/usePageState.ts
import { useCallback, useEffect, useRef, useState } from 'react';

type UsePageStateOptions<T> = {
  householdId: string;              // must be a real household the viewer belongs to
  page: string;                     // e.g., 'finances'
  initial: T;                       // initial shape/value (used until server responds)
  saveDelayMs?: number;             // debounce for saves (default 800ms)
  localKey?: string;                // optional localStorage cache key (e.g. 'houseflow_finance_v4')
  liveIntervalMs?: number;          // polling for live sync (default 2000ms)
};

type UsePageStateReturn<T> = {
  value: T;
  setValue: (next: T | ((prev: T) => T)) => void;
  loading: boolean;                 // true while the first GET is in flight
  saving: boolean;                  // true while a POST is in flight (or queued)
  error: string | null;             // last error (GET/POST)
  saveNow: () => void;              // flush the debounced save immediately
};

function deepEqual(a: unknown, b: unknown) {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
}

export function usePageState<T>(opts: UsePageStateOptions<T>): UsePageStateReturn<T> {
  const {
    householdId,
    page,
    initial,
    saveDelayMs = 800,
    localKey,
    liveIntervalMs = 2000,
  } = opts;

  // ---- state
  const [value, _setValue] = useState<T>(initial);
  const [loading, setLoading] = useState<boolean>(!!householdId);
  const [saving,  setSaving]  = useState<boolean>(false);
  const [error,   setError]   = useState<string | null>(null);

  // ---- refs
  const mountedRef        = useRef<boolean>(false);
  const timerRef          = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef       = useRef<boolean>(false);
  const lastSavedJsonRef  = useRef<string>(JSON.stringify(initial));
  const didHydrateRef     = useRef<boolean>(false);
  const hidRef            = useRef<string>(householdId);
  const pageRef           = useRef<string>(page);
  const abortRef          = useRef<AbortController | null>(null);

  // live sync helpers
  const liveTimerRef      = useRef<ReturnType<typeof setInterval> | null>(null);
  const updatedAtRef      = useRef<string | null>(null);
  const onlineRef         = useRef<boolean>(true);

  // ---- read from localStorage cache (if provided)
  useEffect(() => {
    if (!localKey) return;
    try {
      const raw = localStorage.getItem(localKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        _setValue(parsed);
        lastSavedJsonRef.current = JSON.stringify(parsed);
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localKey]);

  // ---- helper: schedule save
  const scheduleSave = useCallback((data: T) => {
    if (!householdId || !page) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setSaving(true);
    timerRef.current = setTimeout(async () => {
      timerRef.current = null;
      await doSave(data);
    }, Math.max(0, saveDelayMs));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId, page, saveDelayMs]);

  // ---- public setValue (updates local + schedules save)
  const setValue = useCallback((next: T | ((prev: T) => T)) => {
    _setValue(prev => {
      const n = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;

      // cache to localStorage if asked
      if (localKey) {
        try { localStorage.setItem(localKey, JSON.stringify(n)); } catch { /* ignore */ }
      }

      // schedule a save only after initial hydration (avoid saving pre-hydrate defaults)
      if (didHydrateRef.current && householdId && page) {
        scheduleSave(n);
      }

      return n;
    });
  }, [householdId, page, localKey, scheduleSave]);

  // ---- saveNow (flush debounce)
  const saveNow = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void doSave(value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // ---- doSave (POST)  ❗ your API is GET/POST (not PUT)
  const doSave = useCallback(async (data: T) => {
    if (!mountedRef.current || !householdId || !page) { setSaving(false); return; }
    const json = JSON.stringify(data);
    if (json === lastSavedJsonRef.current) { setSaving(false); return; } // nothing changed

    if (inFlightRef.current) {
      // conservative queue: try again shortly
      timerRef.current = setTimeout(() => { void doSave(data); }, 200);
      return;
    }

    inFlightRef.current = true;
    setError(null);
    try {
      const res = await fetch('/api/page-state', {
        method: 'POST', // FIXED from PUT → POST
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // send NextAuth cookies
        body: JSON.stringify({ householdId, page, data }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `Save failed (${res.status})`);
      }

      // record server's timestamp to drive live-sync coherence
      const j = await res.json().catch(() => ({} as any));
      lastSavedJsonRef.current = json;
      if (j?.updatedAt) updatedAtRef.current = j.updatedAt as string;
    } catch (e: any) {
      setError(e?.message || 'Failed to save');
    } finally {
      inFlightRef.current = false;
      setSaving(false);
    }
  }, [householdId, page]);

  // ---- mount/unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; }
      if (liveTimerRef.current) { clearInterval(liveTimerRef.current); liveTimerRef.current = null; }
    };
  }, []);

  // ---- initial load (GET) whenever hid/page changes
  useEffect(() => {
    const hidChanged = hidRef.current !== householdId;
    const pageChanged = pageRef.current !== page;
    if (!householdId || !page) {
      setLoading(false);
      return;
    }

    // reset lifecycle flags when context changes
    if (hidChanged || pageChanged) {
      didHydrateRef.current = false;
      hidRef.current = householdId;
      pageRef.current = page;
      updatedAtRef.current = null;
    }

    // abort any in-flight GET
    if (abortRef.current) { abortRef.current.abort(); }
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    (async () => {
      try {
        const res = await fetch(
          `/api/page-state?householdId=${encodeURIComponent(householdId)}&page=${encodeURIComponent(page)}`,
          { method: 'GET', credentials: 'include', signal: controller.signal }
        );

        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(text || `Load failed (${res.status})`);
        }

        const j = await res.json().catch(() => ({}));
        const serverData = (j?.data ?? null) as T | null;

        if (serverData && mountedRef.current) {
          _setValue(serverData);
          lastSavedJsonRef.current = JSON.stringify(serverData);
        } else {
          // keep local as source of truth
          lastSavedJsonRef.current = JSON.stringify(value);
        }

        updatedAtRef.current = (j?.updatedAt ?? null) as string | null;
        didHydrateRef.current = true;
      } catch (e: any) {
        if (controller.signal.aborted) return;
        setError(e?.message || 'Failed to load');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId, page]);

  // ---- live sync (poll by updatedAt; Vercel-safe)
  useEffect(() => {
    if (!householdId || !page) return;

    if (liveTimerRef.current) clearInterval(liveTimerRef.current);
    liveTimerRef.current = setInterval(async () => {
      if (!mountedRef.current || !onlineRef.current) return;

      try {
        const r = await fetch(
          `/api/page-state?householdId=${encodeURIComponent(householdId)}&page=${encodeURIComponent(page)}`,
          { method: 'GET', credentials: 'include' }
        );
        if (!r.ok) return;
        const j = await r.json().catch(() => ({}));
        const remoteUpdatedAt = (j?.updatedAt ?? null) as string | null;

        if (remoteUpdatedAt && remoteUpdatedAt !== updatedAtRef.current) {
          // remote changed — accept server truth
          const serverData = j?.data as T;
          _setValue(serverData);
          lastSavedJsonRef.current = JSON.stringify(serverData);
          updatedAtRef.current = remoteUpdatedAt;
        }
      } catch {
        /* ignore transient errors */
      }
    }, Math.max(1000, liveIntervalMs));

    return () => {
      if (liveTimerRef.current) { clearInterval(liveTimerRef.current); liveTimerRef.current = null; }
    };
  }, [householdId, page, liveIntervalMs]);

  // ---- network status (pause live checks if offline)
  useEffect(() => {
    function on() { onlineRef.current = true; }
    function off() { onlineRef.current = false; }
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // ---- also persist to localStorage whenever value changes (best-effort)
  useEffect(() => {
    if (!localKey) return;
    try { localStorage.setItem(localKey, JSON.stringify(value)); } catch { /* ignore */ }
  }, [localKey, value]);

  return { value, setValue, loading, saving, error, saveNow };
}

export default usePageState;
