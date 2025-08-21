import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';

/**
 * Resolves a householdId the viewer can actually access:
 * 1) If URL ?hid=... is present AND the viewer is a member → use it
 * 2) Else if session has user.activeHouseholdId AND viewer is a member → use it
 * 3) Else POST /api/household/create-default → returns { householdId }
 */
export function useHouseholdId() {
  const { status, data: session } = useSession();
  const [householdId, setHouseholdId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function isMember(hid: string) {
      const r = await fetch(`/api/household/members?householdId=${encodeURIComponent(hid)}`, {
        method: 'GET',
        credentials: 'include',
      });
      return r.ok;
    }

    async function run() {
      if (status !== 'authenticated') return;
      setLoading(true); setError(null);
      try {
        const qs = new URLSearchParams(window.location.search);
        const qsHid = qs.get('hid') || '';

        // 1) Accept ?hid only if viewer is a member
        if (qsHid) {
          try {
            if (await isMember(qsHid)) { if (mounted) setHouseholdId(qsHid); return; }
          } catch { /* ignore and continue */ }
        }

        // 2) Try session activeHouseholdId (only if member)
        const sessHid = (session as any)?.user?.activeHouseholdId as string | undefined;
        if (sessHid) {
          try {
            if (await isMember(sessHid)) { if (mounted) setHouseholdId(sessHid); return; }
          } catch { /* ignore and continue */ }
        }

        // 3) Ensure a default personal household exists (creates membership)
        const r = await fetch('/api/household/create-default', {
          method: 'POST',
          credentials: 'include',
        });
        const body = await r.json().catch(() => ({}));
        if (!r.ok || !body?.householdId) throw new Error(body?.error || 'Could not resolve household');
        if (mounted) setHouseholdId(body.householdId);
      } catch (e: any) {
        if (mounted) setError(e?.message || 'Failed to resolve household');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    run();
    return () => { mounted = false; };
  }, [status, session]);

  return { householdId, loading, error };
}
