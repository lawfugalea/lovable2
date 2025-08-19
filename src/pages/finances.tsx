// /src/pages/finances.tsx
import Head from 'next/head';
import Layout from '@/components/Layout';
import { useEffect, useMemo, useState } from 'react';

type Account = { id: string; name: string; balance: number; householdId: string };
type Earner = { id: string; name: string; monthlyIncome: number; householdId: string };
type FinanceSettings = { householdId: string; personalKeepsPerUser: number; monthlyTargets: any };

type FinanceData = {
  accounts: Account[];
  earners: Earner[];
  settings: FinanceSettings | null;
};

export default function FinancesPage() {
  const [loading, setLoading] = useState(true);
  const [householdId, setHouseholdId] = useState<string>('');
  const [data, setData] = useState<FinanceData>({ accounts: [], earners: [], settings: null });
  const [error, setError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [earners, setEarners] = useState<Earner[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/finances', { credentials: 'include' });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j?.error || `Fetch failed (${res.status})`);
        }
        const j = await res.json();
        if (!mounted) return;
        setHouseholdId(j.householdId || '');
        const payload: FinanceData = j.data || { accounts: [], earners: [], settings: null };
        setData(payload);
        setAccounts(payload.accounts || []);
        setEarners(payload.earners || []);
        setSettings(payload.settings || null);
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message || 'Failed to load finances');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const totalIncome = useMemo(
    () => earners.reduce((sum, e) => sum + (Number(e.monthlyIncome) || 0), 0),
    [earners]
  );

  const personalKeepsTotal = useMemo(() => {
    const perUser = Number(settings?.personalKeepsPerUser || 0);
    const membersCount = Math.max(earners.length, 1);
    return perUser * membersCount;
  }, [settings?.personalKeepsPerUser, earners.length]);

  const save = async () => {
    setError(null);
    try {
      const res = await fetch('/api/finances', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accounts: accounts.map(({ id, name, balance }) => ({ id, name, balance })),
          earners: earners.map(({ id, name, monthlyIncome }) => ({ id, name, monthlyIncome })),
          settings: settings
            ? {
                personalKeepsPerUser: Number(settings.personalKeepsPerUser) || 0,
                monthlyTargets: settings.monthlyTargets || {},
              }
            : null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `Save failed (${res.status})`);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to save');
    }
  };

  const addAccount = () =>
    setAccounts((prev) => [...prev, { id: '', name: 'New Account', balance: 0, householdId }]);

  const addEarner = () =>
    setEarners((prev) => [...prev, { id: '', name: 'New Earner', monthlyIncome: 0, householdId }]);

  const removeAccount = (idx: number) =>
    setAccounts((prev) => prev.filter((_, i) => i !== idx));

  const removeEarner = (idx: number) =>
    setEarners((prev) => prev.filter((_, i) => i !== idx));

  return (
    <Layout>
      <Head>
        <title>Finances</title>
      </Head>

      <div className="mx-auto max-w-4xl px-4 py-6">
        <h1 className="text-2xl font-semibold">Finances</h1>
        <p className="text-sm text-gray-500 mt-1">
          Active household: <span className="font-mono">{householdId || '—'}</span>
        </p>

        {loading && <div className="mt-6">Loading…</div>}
        {error && (
          <div className="mt-6 rounded-md bg-red-50 p-3 text-red-700 border border-red-200">
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            {/* Earners */}
            <section className="mt-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium">Earners</h2>
                <button
                  onClick={addEarner}
                  className="rounded-lg border px-3 py-1 hover:bg-gray-50"
                >
                  + Add Earner
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {earners.map((e, idx) => (
                  <div
                    key={`${e.id || 'new'}-${idx}`}
                    className="grid grid-cols-12 gap-3 rounded-lg border p-3"
                  >
                    <input
                      className="col-span-6 rounded-md border px-3 py-2"
                      placeholder="Name"
                      value={e.name}
                      onChange={(ev) =>
                        setEarners((prev) => {
                          const copy = [...prev];
                          copy[idx] = { ...copy[idx], name: ev.target.value };
                          return copy;
                        })
                      }
                    />
                    <input
                      className="col-span-4 rounded-md border px-3 py-2"
                      placeholder="Monthly income"
                      type="number"
                      value={e.monthlyIncome}
                      onChange={(ev) =>
                        setEarners((prev) => {
                          const copy = [...prev];
                          copy[idx] = {
                            ...copy[idx],
                            monthlyIncome: Number(ev.target.value || 0),
                          };
                          return copy;
                        })
                      }
                    />
                    <div className="col-span-2 flex items-center justify-end">
                      <button
                        onClick={() => removeEarner(idx)}
                        className="rounded-md border px-3 py-2 hover:bg-gray-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                {earners.length === 0 && (
                  <div className="text-sm text-gray-500">No earners yet</div>
                )}
              </div>
              <div className="mt-2 text-sm">
                <span className="font-medium">Total monthly income:</span> €{totalIncome.toFixed(2)}
              </div>
            </section>

            {/* Accounts */}
            <section className="mt-8">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium">Accounts</h2>
                <button
                  onClick={addAccount}
                  className="rounded-lg border px-3 py-1 hover:bg-gray-50"
                >
                  + Add Account
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {accounts.map((a, idx) => (
                  <div
                    key={`${a.id || 'new'}-${idx}`}
                    className="grid grid-cols-12 gap-3 rounded-lg border p-3"
                  >
                    <input
                      className="col-span-6 rounded-md border px-3 py-2"
                      placeholder="Account name"
                      value={a.name}
                      onChange={(ev) =>
                        setAccounts((prev) => {
                          const copy = [...prev];
                          copy[idx] = { ...copy[idx], name: ev.target.value };
                          return copy;
                        })
                      }
                    />
                    <input
                      className="col-span-4 rounded-md border px-3 py-2"
                      placeholder="Balance"
                      type="number"
                      value={a.balance}
                      onChange={(ev) =>
                        setAccounts((prev) => {
                          const copy = [...prev];
                          copy[idx] = { ...copy[idx], balance: Number(ev.target.value || 0) };
                          return copy;
                        })
                      }
                    />
                    <div className="col-span-2 flex items-center justify-end">
                      <button
                        onClick={() => removeAccount(idx)}
                        className="rounded-md border px-3 py-2 hover:bg-gray-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                {accounts.length === 0 && (
                  <div className="text-sm text-gray-500">No accounts yet</div>
                )}
              </div>
            </section>

            {/* Settings */}
            <section className="mt-8">
              <h2 className="text-lg font-medium">Settings</h2>
              <div className="mt-3 grid grid-cols-12 gap-3 rounded-lg border p-3">
                <label className="col-span-6 text-sm text-gray-700">
                  Personal keeps per user
                  <input
                    className="mt-1 w-full rounded-md border px-3 py-2"
                    type="number"
                    placeholder="e.g. 500"
                    value={settings?.personalKeepsPerUser ?? 0}
                    onChange={(ev) =>
                      setSettings((prev) => ({
                        householdId,
                        personalKeepsPerUser: Number(ev.target.value || 0),
                        monthlyTargets: prev?.monthlyTargets || {},
                      }))
                    }
                  />
                </label>
                <div className="col-span-6 flex items-end">
                  <div className="text-sm">
                    <div>
                      <span className="font-medium">Total personal keeps:</span> €
                      {personalKeepsTotal.toFixed(2)}
                    </div>
                    <div className="text-gray-500">
                      {earners.length} member{earners.length === 1 ? '' : 's'} × €
                      {Number(settings?.personalKeepsPerUser || 0).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Actions */}
            <div className="mt-8 flex gap-3">
              <button
                onClick={save}
                className="rounded-md bg-black px-4 py-2 text-white hover:opacity-90"
              >
                Save
              </button>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
