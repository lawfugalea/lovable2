// src/pages/settings.tsx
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
      if (hid) {
        if (mounted) setHouseholdId(hid);
        setLoadingHid(false);
        return;
      }

      const sessHid = (session as any)?.user?.activeHouseholdId as string | undefined;
      if (sessHid) {
        if (mounted) setHouseholdId(sessHid);
        setLoadingHid(false);
        return;
      }

      try {
        const r = await fetch('/api/household/create-default', {
          method: 'POST',
          credentials: 'include',
        });
        const ct = r.headers.get('content-type') || '';
        const body = ct.includes('application/json') ? await r.json() : await r.text();
        const newHid = (body as any)?.householdId as string | undefined;
        if (mounted) setHouseholdId(newHid || '');
      } finally {
        if (mounted) setLoadingHid(false);
      }
    })();
    return () => {
      mounted = false;
    };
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

      {/* Gradient header */}
      <section className="mx-4 sm:mx-6 mt-4 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-6 sm:p-7 shadow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Household Settings</h1>
            <p className="mt-1 text-sm/relaxed text-white/80">Manage members and invites for your household.</p>

            <div className="mt-3 text-xs text-white/80">
              Household: <span className="font-mono">{householdId || '—'}</span>
            </div>

            {/* Logged in as */}
            <div className="mt-1 text-xs text-white/80">
              Logged in as:{' '}
              <span className="font-medium">
                {(session?.user?.name || session?.user?.email) ?? '—'}
              </span>
            </div>

            {/* “Joined” banner (after invite accept redirect adds ?joined=1) */}
            {typeof window !== 'undefined' &&
              new URLSearchParams(window.location.search).get('joined') === '1' && (
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-white/15 px-3 py-1.5 text-xs">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-300" />
                  You have successfully joined this household 🎉
                </div>
              )}
          </div>

          <button
            onClick={() => signOut({ callbackUrl: '/' })}
            className="rounded-xl bg-white/15 border border-white/25 px-3 py-1.5 text-xs hover:bg-white/20"
          >
            Sign out
          </button>
        </div>
      </section>

      <main className="mx-4 sm:mx-6 my-6 grid gap-6">
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-2 text-gray-900">Invite a member</h2>
          <p className="text-sm text-gray-600 mb-4">Invite your partner to access the same Finances & Shopping data.</p>
          <InvitePanel />
        </section>

        <PendingInvites householdId={householdId} />
        <Members householdId={householdId} />
      </main>
    </Layout>
  );
}

/* -------------------- Members (owner can remove) -------------------- */

function Members({ householdId }: { householdId: string }) {
  const [items, setItems] = useState<Array<{
    id: string;
    role: 'OWNER' | 'MEMBER';
    createdAt: string;
    user: { id: string; name: string | null; email: string; createdAt: string };
  }>>([]);
  const [viewerRole, setViewerRole] = useState<'OWNER' | 'MEMBER' | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const r = await fetch(
        `/api/household/members?householdId=${encodeURIComponent(householdId)}`,
        { credentials: 'include' }
      );
      if (!r.ok) throw new Error(await r.text());
      const j = await r.json();
      setViewerRole(j.viewerRole || null);
      setItems(j.members || []);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (householdId) void load();
  }, [householdId]);

  async function onRemove(memberId: string) {
    if (!confirm('Remove this member from the household?')) return;
    const r = await fetch(`/api/household/members/${memberId}/remove`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!r.ok) {
      const msg = await r.text();
      alert(`Remove failed: ${msg || r.status}`);
      return;
    }
    setItems(prev => prev.filter(m => m.id !== memberId)); // optimistic UI
  }

  return (
    <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
      <h2 className="text-lg font-semibold mb-3 text-gray-900">Members</h2>
      {loading ? (
        <div className="text-sm text-gray-500">Loading…</div>
      ) : err ? (
        <div className="text-sm text-red-600">{err}</div>
      ) : items.length === 0 ? (
        <div className="text-sm text-gray-500">No members yet.</div>
      ) : (
        <ul className="space-y-3">
          {items.map((m) => (
            <li
              key={m.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50 p-3"
            >
              <div className="min-w-0">
                <div className="text-sm text-gray-900 truncate">
                  {m.user.name || m.user.email}
                </div>
                <div className="text-xs text-gray-600">
                  Role: {m.role.toLowerCase()} • Joined: {new Date(m.createdAt).toLocaleString()}
                </div>
              </div>

              {viewerRole === 'OWNER' && m.role !== 'OWNER' && (
                <button
                  onClick={() => onRemove(m.id)}
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700 hover:bg-red-100"
                  title="Remove this member from the household"
                >
                  Remove
                </button>
              )}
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

/* -------------------- Pending Invites -------------------- */

function PendingInvites({ householdId }: { householdId: string }) {
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const r = await fetch(
        `/api/household/invites?householdId=${encodeURIComponent(householdId)}`,
        { credentials: 'include' }
      );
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

  useEffect(() => {
    if (householdId) load();
  }, [householdId]);

  async function onResend(id: string) {
    const r = await fetch(`/api/household/invites/${id}/resend`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!r.ok) alert(`Resend failed: ${await r.text()}`); else alert('Resent ✅');
  }

  async function onRevoke(id: string) {
    if (!confirm('Revoke this invite?')) return;
    const r = await fetch(`/api/household/invites/${id}/revoke`, {
      method: 'POST',
      credentials: 'include',
    });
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
                  Role: {inv.role.toLowerCase()} • Expires:&nbsp;{new Date(inv.expiresAt).toLocaleString()}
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
