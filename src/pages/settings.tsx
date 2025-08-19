import Head from 'next/head';
import Layout from '../components/Layout';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import InvitePanel from '@/components/InvitePanel';

type InviteItem = {
  id: string;
  householdId: string;
  email?: string | null;
  role: 'OWNER' | 'MEMBER';
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  token?: string;
  expiresAt: string;
  createdAt?: string;
};

export default function SettingsPage() {
  const { status, data: session } = useSession();

  // Discover householdId for listing invites (InvitePanel handles its own, but we need it here too)
  const [householdId, setHouseholdId] = useState<string>('');
  const [loadingHid, setLoadingHid] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (status !== 'authenticated') return;
      // prefer ?hid=... in URL
      const qs = new URLSearchParams(window.location.search);
      const hid = qs.get('hid');
      if (hid && mounted) {
        setHouseholdId(hid);
        setLoadingHid(false);
        return;
      }
      // if session carries it (optional future), use it
      const sessHid = (session as any)?.user?.activeHouseholdId as string | undefined;
      if (sessHid && mounted) {
        setHouseholdId(sessHid);
        setLoadingHid(false);
        return;
      }
      // fallback: create/get default
      try {
        const r = await fetch('/api/household/create-default', { method: 'POST' });
        const j = await r.json();
        if (mounted) setHouseholdId(j?.householdId || '');
      } finally {
        if (mounted) setLoadingHid(false);
      }
    })();
    return () => { mounted = false; };
  }, [status, session]);

  if (status === 'loading' || loadingHid) {
    return (
      <Layout>
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-gray-400">Loading…</div>
      </Layout>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <Layout>
        <div className="p-6 text-red-400">Sign in required</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Household Settings – Houseflow</title>
      </Head>

      <main className="mx-auto max-w-3xl px-4 py-6 space-y-6">
        <header className="mb-2 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Household Settings</h1>
          <span className="text-xs text-gray-400">
            Household:&nbsp;
            <span className="font-mono text-gray-300">{householdId || '—'}</span>
          </span>
        </header>

        {/* Invite panel (handles creation + email sending and shows accept link) */}
        <section className="rounded-xl border border-gray-800/30 bg-gray-900/30 p-4">
          <h2 className="text-lg font-semibold mb-3">Invite a member</h2>
          <p className="text-sm text-gray-400 mb-3">
            Send an email invite or share the link so your partner can join this household and access Finances & Shopping.
          </p>
          <InvitePanel />
        </section>

        {/* Pending invites list with actions */}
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
      if (!r.ok) throw new Error(await r.text());
      const j = await r.json();
      setInvites(j.invites || []);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load invites');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!householdId) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId]);

  async function onResend(id: string) {
    const r = await fetch(`/api/household/invites/${id}/resend`, { method: 'POST' });
    if (!r.ok) {
      const t = await r.text();
      alert(`Resend failed: ${t}`);
    } else {
      alert('Resent ✅');
    }
  }

  async function onRevoke(id: string) {
    if (!confirm('Revoke this invite?')) return;
    const r = await fetch(`/api/household/invites/${id}/revoke`, { method: 'POST' });
    if (!r.ok) {
      const t = await r.text();
      alert(`Revoke failed: ${t}`);
    } else {
      setInvites(prev => prev.filter(v => v.id !== id));
    }
  }

  if (loading) {
    return (
      <section className="rounded-xl border border-gray-800/30 bg-gray-900/30 p-4">
        <h2 className="text-lg font-semibold mb-3">Pending invites</h2>
        <div className="text-sm text-gray-400">Loading…</div>
      </section>
    );
  }

  if (err) {
    return (
      <section className="rounded-xl border border-gray-800/30 bg-gray-900/30 p-4">
        <h2 className="text-lg font-semibold mb-3">Pending invites</h2>
        <div className="text-sm text-red-400">{err}</div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-gray-800/30 bg-gray-900/30 p-4">
      <h2 className="text-lg font-semibold mb-3">Pending invites</h2>

      {invites.length === 0 ? (
        <div className="text-sm text-gray-400">No pending invites.</div>
      ) : (
        <ul className="space-y-3">
          {invites.map(inv => (
            <li
              key={inv.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-gray-800/50 bg-black/20 p-3"
            >
              <div className="min-w-0">
                <div className="text-sm text-gray-200 truncate">
                  {inv.email || <span className="italic text-gray-400">Link-only invite</span>}
                </div>
                <div className="text-xs text-gray-500">
                  Role: {inv.role.toLowerCase()} • Expires:&nbsp;
                  {new Date(inv.expiresAt).toLocaleString()}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Copy accept link (we can reconstruct from token only in dev; better is to call create to get URL) */}
                {/* Fallback: ask user to use the link from creation panel; for pending list we just show actions */}
                {inv.email && (
                  <button
                    className="rounded border border-gray-700 px-2 py-1 text-xs hover:bg-gray-800"
                    onClick={() => onResend(inv.id)}
                    title="Resend email"
                  >
                    Resend
                  </button>
                )}
                <button
                  className="rounded border border-gray-700 px-2 py-1 text-xs text-red-300 hover:bg-red-950/30"
                  onClick={() => onRevoke(inv.id)}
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
          className="rounded border border-gray-700 px-3 py-1 text-xs hover:bg-gray-800"
          onClick={load}
        >
          Refresh
        </button>
      </div>
    </section>
  );
}
