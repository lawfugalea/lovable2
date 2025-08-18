import { useEffect, useRef, useState } from 'react';

type UsePageStateOpts<T> = {
  householdId: string;
  page: string;     // "finances", "shopping", ...
  localKey: string; // localStorage backup key
  initial: T;       // initial value used if nothing in DB/local
  debounceMs?: number;
};

export function usePageState<T extends Record<string, any>>({
  householdId,
  page,
  localKey,
  initial,
  debounceMs = 500,
}: UsePageStateOpts<T>) {
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<T>(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load state: DB first, fallback to localStorage
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`/api/state?householdId=${encodeURIComponent(householdId)}&page=${encodeURIComponent(page)}`);
        if (r.ok) {
          const j = await r.json();
          if (!cancelled && j?.ok && j.data) {
            setState(j.data as T);
          } else {
            const raw = localStorage.getItem(localKey);
            if (!cancelled && raw) setState(JSON.parse(raw) as T);
          }
        }
      } catch {
        const raw = localStorage.getItem(localKey);
        if (!cancelled && raw) setState(JSON.parse(raw) as T);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => { cancelled = true; };
  }, [householdId, page, localKey]);

  // Save state: localStorage immediately, DB after debounce
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(localKey, JSON.stringify(state));

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      fetch(`/api/state?householdId=${encodeURIComponent(householdId)}&page=${encodeURIComponent(page)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: state }),
      }).catch(() => {});
    }, debounceMs);

    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [hydrated, householdId, page, localKey, state, debounceMs]);

  return { state, setState, hydrated };
}
