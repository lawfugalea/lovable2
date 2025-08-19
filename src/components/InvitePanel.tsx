import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';

type CreateInviteResponse = {
  id: string;
  acceptUrl: string;
  expiresAt: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  email?: string | null;
  role: 'OWNER' | 'MEMBER';
  emailStatus?: { ok: boolean; error?: string };
};

export default function InvitePanel() {
  const { data: session, status } = useSession();
  const [householdId, setHouseholdId] = useState<string>('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CreateInviteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const disabled = submitting || !email || !householdId || status !== 'authenticated';

  // 1) On mount, ensure we have a householdId. If none, create a default one.
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (status !== 'authenticated') return;
      // Prefer ?hid= from URL if present
      const qs = new URLSearchParams(window.location.search);
      const hid = qs.get('hid');
      if (hid) {
        if (mounted) setHouseholdId(hid);
        return;
      }
      // If you already store activeHouseholdId in session, prefer that:
      const sessionHid = (session as any)?.user?.activeHouseholdId as string | undefined;
      if (sessionHid) {
        if (mounted) setHouseholdId(sessionHid);
        return;
      }
      // Fallback: ask backend to create/get default household
      try {
        const r = await fetch('/api/household/create-default', { method: 'POST' });
        if (!r.ok) throw new Error(await r.text());
        const json = await r.json();
        if (json?.householdId && mounted) setHouseholdId(json.householdId);
      } catch (e: any) {
        setError(e?.message || 'Could not get a household');
      }
    })();
    return () => {
      mounted = false;
    };
  }, [status, session]);

  async function onInviteClick() {
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch('/api/household/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          householdId,
          email: email.trim().toLowerCase(),
          role: 'MEMBER',
        }),
      });
      const text = await r.text();
      if (!r.ok) throw new Error(text || `Invite failed (${r.status})`);
      const json = JSON.parse(text) as CreateInviteResponse;
      setResult(json);
      if (json.emailStatus && !json.emailStatus.ok) {
        setError(`Email didn’t send: ${json.emailStatus.error || 'unknown error'}`);
      }
      setEmail('');
    } catch (e: any) {
      setError(e?.message || 'Invite failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-gray-800/40 bg-gray-900/20 p-4">
      <h3 className="text-lg font-semibold mb-3">Invite to household</h3>

      <div className="mb-2 text-xs text-gray-400">
        Household:&nbsp;
        <span className="font-mono text-gray-300">{householdId || 'loading…'}</span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="partner@example.com"
          className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-gray-100 placeholder-gray-500 outline-none focus:border-gray-500"
        />
        <button
          type="button"
          onClick={onInviteClick}
          disabled={disabled}
          className={`rounded-lg px-4 py-2 text-sm ${
            disabled
              ? 'cursor-not-allowed bg-gray-800 text-gray-500'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
        >
          {submitting ? 'Sending…' : 'Invite'}
        </button>
      </div>

      {error && (
        <div className="mt-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-3 text-sm text-gray-200 space-y-2">
          <div>
            Invite created for <span className="font-medium">{result.email || 'link-only'}</span>
            {result.emailStatus?.ok ? ' — email sent ✅' : result.email ? ' — email failed ❌' : null}
          </div>
          <div className="text-xs text-gray-400">
            Accept link (share if needed):
            <div className="mt-1 flex items-center gap-2">
              <code className="break-all rounded bg-black/30 px-2 py-1">{result.acceptUrl}</code>
              <button
                type="button"
                className="rounded border border-gray-600 px-2 py-1 hover:bg-gray-800"
                onClick={() => navigator.clipboard.writeText(result.acceptUrl)}
              >
                Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
