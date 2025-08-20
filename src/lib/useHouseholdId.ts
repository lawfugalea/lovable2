import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';

/**
 * Derives (and if needed, creates) a householdId for the current signed-in user.
 * Priority: ?hid in URL > session.user.activeHouseholdId > POST /api/household/create-default
 */
export function useHouseholdId() {
  const { status, data: session } = useSession();
  const [householdId, setHouseholdId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      if (status !== 'authenticated') return;
      try {
        // 1) from query
        const qs = new URLSearchParams(window.location.search);
        const hid = qs.get('hid');
        if (hid) {
          if (mounted) setHouseholdId(hid);
          return;
        }

        // 2) from session (if present)
        const sessHid = (session as any)?.user?.activeHouseholdId as string | undefined;
        if (sessHid) {
          if (mounted) setHouseholdId(sessHid);
          return;
        }

        // 3) create default on server (returns a stable id for this user)
        const r = await fetch('/api/household/create-default', { method: 'POST' });
        if (!r.ok) throw new Error(await r.text());
        const j = await r.json();
        if (mounted) setHouseholdId(j?.householdId || '');
      } catch (e: any) {
        if (mounted) setError(e?.message || 'Could not get a household');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => { mounted = false; };
  }, [status, session]);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'unauthenticated') setLoading(false);
  }, [status]);

  return { householdId, loading, error, status };
}
