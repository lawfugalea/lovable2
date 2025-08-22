import { useEffect, useState } from 'react';

export function useHouseholdId() {
  const [householdId, setHouseholdId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = new URLSearchParams(window.location.search);
        const hid = qs.get('hid');

        if (hid) {
          // if a hid is provided in the URL, make it active and use it
          await fetch('/api/household/active', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ householdId: hid }),
          });
          if (!cancelled) { setHouseholdId(hid); setLoading(false); }
          return;
        }

        // otherwise, ask server which household is active (cookie or earliest membership)
        const r = await fetch('/api/household/active', { credentials: 'include' });
        if (r.ok) {
          const j = await r.json();
          if (!cancelled) { setHouseholdId(j.householdId || ''); setLoading(false); }
          return;
        }

        // last resort: create a default household (owner) for this user
        const r2 = await fetch('/api/household/create-default', { method: 'POST', credentials: 'include' });
        const j2 = await r2.json();
        await fetch('/api/household/active', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ householdId: j2.householdId }),
        });
        if (!cancelled) { setHouseholdId(j2.householdId || ''); setLoading(false); }
      } catch (e: any) {
        if (!cancelled) { setError(e?.message || 'Failed to resolve household'); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return { householdId, loading, error };
}

export default useHouseholdId;
