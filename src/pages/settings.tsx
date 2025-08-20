import Head from 'next/head';
import Layout from '../components/Layout';
import { useEffect, useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import InvitePanel from '@/components/InvitePanel';

type InviteItem = {
  id: string;
  householdId: string;
  email?: string | null;
  role: 'OWNER' | 'MEMBER';
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
};

export default function SettingsPage() {
  const { status, data: session } = useSession();
  const [householdId, setHouseholdId] = useState<string>('');
  const [loadingHid, setLoadingHid] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (status !== 'authenticated') return;
      const qs = new URLSearchParams(window.location.search);
      const hid = qs.get('hid');
      if (hid) { if (mounted) setHouseholdId(hid); setLoadingHid(false); return; }
      const sessHid = (session as any)?.user?.activeHouseholdId as string | undefined;
      if (sessHid) { if (mounted) setHouseholdId(sessHid); setLoadingHid(false); return; }
      try {
        const r = await fetch('/api/household/create-default', { method: 'POST' });
        // Be tolerant if server ever returns non-JSON (e.g., an HTML error)
        const ct = r.headers.get('content-type') || '';
        const body = ct.includes('application/json') ? await r.json() : await r.text();
        const newHid = (body as any)?.householdId as string | undefined;
        if (mounted) setHouseholdId(newHid || '');
      } finally {
        if (mounted) setLoadingHid(false);
      }
    })();
    return () => { mounted = false; };
  }, [status, session]);

  if (status === 'loading' || loadingHid) {
    return (
      <Layout>
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-gray-500">Loading…</div>
      </Layout>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <Layout>
        <div className="p-6 text-red-600">Sign in required</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head><title>Household Settings – Houseflow</title></Head>

      {/* Gradient header (now with a Sign out button) */}
      <section className="mx-4 sm:mx-6 mt-4 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-6 sm:p-7 shadow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Household Settings</h1>
            <p className="mt-1 text-sm/relaxed text-white/80">
              Manage members and invites for your household.
            </p>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: '/' })}
            className="rounded-xl border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 shadow-sm"
          >
            Sign out
          </button>
        </div>
        <div className="mt-3 text-xs text-white/80">
          Household:&nbsp;<span className="font-mono">{householdId || '—'}</span>
        </div>
      </section>

      <main className="mx-4 sm:mx-6 my-6 grid gap-6">
        {/* Invite */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-2 text-gray-900">Invite a member</h2>
          <p className="text-sm text-gray-600 mb-4">
            Invite your partner to access the same Finances & Shopping data.
          </p>
          <InvitePanel />
        </section>

        {/* Pending invites */}
        <PendingInvites householdId={householdId} />
      </main>
    </Layout>
  );
}

function PendingInvites({ householdId }: { householdId: string }) {
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const r = await fetch(`/api/household/invites?householdId=${encodeURIComponent(householdId)}`);
      const ct = r.headers.get('content-type') || '';
      const data = ct.includes('application/json') ? await r.json() : await r.text();
      if (!r.ok) throw new Error(typeof data === 'string' ? data : data?.error || 'Failed to load invites');
      setInvites((data as any).invites || []);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load invites');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (householdId) load(); }, [householdId]);

  async function onResend(id: string) {
    const r = await fetch(`/api/household/invites/${id}/resend`, { method: 'POST' });
    if (!r.ok) alert(`Resend failed: ${await r.text()}`); else alert('Resent ✅');
  }

  async function onRevoke(id: string) {
    if (!confirm('Revoke this invite?')) return;
    const r = await fetch(`/api/household/invites/${id}/revoke`, { method: 'POST' });
    if (!r.ok) alert(`Revoke failed: ${await r.text()}`);
    else setInvites(prev => prev.filter(v => v.id !== id));
  }

  return (
    <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
      <h2 className="text-lg font-semibold mb-3 text-gray-900">Pending invites</h2>

      {loading ? (
        <div className="text-sm text-gray-500">Loading…</div>
      ) : err ? (
        <div className="text-sm text-red-600">{err}</div>
      ) : invites.length === 0 ? (
        <div className="text-sm text-gray-500">No pending invites.</div>
      ) : (
        <ul className="space-y-3">
          {invites.map(inv => (
            <li
              key={inv.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50 p-3"
            >
              <div className="min-w-0">
                <div className="text-sm text-gray-900 truncate">
                  {inv.email || <span className="italic text-gray-600">Link-only invite</span>}
                </div>
                <div className="text-xs text-gray-600">
                  Role: {inv.role.toLowerCase()} • Expires:&nbsp;
                  {new Date(inv.expiresAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {inv.email && (
                  <button
                    onClick={() => onResend(inv.id)}
                    className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs hover:bg-gray-50"
                  >
                    Resend
                  </button>
                )}
                <button
                  onClick={() => onRevoke(inv.id)}
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700 hover:bg-red-100"
                >
                  Revoke
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3">
        <button
          className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs hover:bg-gray-50"
          onClick={load}
        >
          Refresh
        </button>
      </div>
    </section>
  );
}
