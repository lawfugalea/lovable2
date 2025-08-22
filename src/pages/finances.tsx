import Head from 'next/head';
import Layout from '@/components/Layout';
import { useSession } from 'next-auth/react';
import { useMemo, useState } from 'react';
import { useHouseholdId } from '@/lib/useHouseholdId';
import usePageState from '@/hooks/usePageState';

type Account = { id: string; name: string; startingBalance?: number };
type Tx = { id: string; accountId: string; amount: number; note?: string; date: string };
type FinancesState = { accounts: Account[]; transactions: Tx[] };

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2, 10));

export default function FinancesPage() {
  const { status } = useSession();
  const { householdId, loading: hidLoading, error: hidError } = useHouseholdId();

  if (status === 'loading' || hidLoading) {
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
  if (!householdId) {
    return (
      <Layout>
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-gray-500">
          Creating or locating your household…
        </div>
      </Layout>
    );
  }

  return <FinancesCore householdId={householdId} hidError={hidError} />;
}

function FinancesCore({ householdId, hidError }: { householdId: string; hidError?: string | null }) {
  const { value, setValue, loading, saving, error } = usePageState<FinancesState>({
    householdId,
    page: 'finances',
    initial: { accounts: [], transactions: [] },
    saveDelayMs: 600,
    localKey: 'houseflow_finances_v1',
    liveIntervalMs: 2000,
  });

  const accounts: Account[] = value.accounts ?? [];
  const txs: Tx[] = value.transactions ?? [];

  // UI local inputs
  const [accName, setAccName] = useState<string>('');
  const [expAmount, setExpAmount] = useState<string>(''); // positive number, we store as negative internally
  const [expNote, setExpNote] = useState<string>('');
  const [expAccountId, setExpAccountId] = useState<string>('');

  function addAccount(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const next: FinancesState = {
      accounts: [...accounts, { id: newId(), name: trimmed }],
      transactions: txs,
    };
    setValue(next);
    setAccName('');
  }

  function removeAccount(id: string) {
    const nextAccounts = accounts.filter((a: Account) => a.id !== id);
    const nextTx = txs.filter((t: Tx) => t.accountId !== id);
    setValue({ accounts: nextAccounts, transactions: nextTx });
    if (expAccountId === id) setExpAccountId('');
  }

  function addExpense(accountId: string, amountStr: string, note?: string) {
    const amt = Number(amountStr);
    if (!accountId || !isFinite(amt) || amt === 0) return;
    const tx: Tx = {
      id: newId(),
      accountId,
      amount: -Math.abs(amt),
      note: note?.trim() || undefined,
      date: new Date().toISOString(),
    };
    setValue({ accounts, transactions: [tx, ...txs] });
    setExpAmount('');
    setExpNote('');
  }

  const total = useMemo<number>(() => {
    return accounts.reduce((sum: number, a: Account) => {
      const base = a.startingBalance ?? 0;
      const delta = txs.filter((t: Tx) => t.accountId === a.id).reduce((s: number, t: Tx) => s + t.amount, 0);
      return sum + base + delta;
    }, 0);
  }, [accounts, txs]);

  function formatCurrency(n: number) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(n); }
    catch { return `${n.toFixed(2)} €`; }
  }

  return (
    <Layout>
      <Head><title>Finances – Houseflow</title></Head>

      {/* Header */}
      <section className="mx-4 sm:mx-6 mt-4 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-6 sm:p-7 shadow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Finances</h1>
            <p className="mt-1 text-sm/relaxed text-white/80">Track accounts and expenses for your household.</p>
            <div className="mt-2 text-xs text-white/80">Household: <span className="font-mono">{householdId}</span></div>
            {hidError && <div className="mt-2 text-xs text-rose-100">{hidError}</div>}
            <div className="mt-2 text-[11px]">
              {loading ? 'Loading…' : saving ? 'Saving…' : error ? <span className="text-rose-100">{error}</span> : 'All changes saved'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-white/80">Total</div>
            <div className="text-lg font-semibold">{formatCurrency(total)}</div>
          </div>
        </div>
      </section>

      <main className="mx-4 sm:mx-6 my-6 grid gap-6">

        {/* Accounts */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-3 text-gray-900">Accounts</h2>
          <form
            onSubmit={(e) => { e.preventDefault(); addAccount(accName); }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Account name (e.g., Monthly Expense)"
              className="flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            />
            <button
              type="submit"
              className="rounded-xl bg-fuchsia-600 text-white px-4 py-2 text-sm font-medium shadow-sm hover:bg-fuchsia-700"
            >
              Add account
            </button>
          </form>

          {accounts.length === 0 ? (
            <div className="mt-4 text-sm text-gray-500">No accounts yet.</div>
          ) : (
            <ul className="mt-4 divide-y divide-gray-100">
              {accounts.map((a: Account) => (
                <li key={a.id} className="py-2 flex items-center justify-between">
                  <div className="text-sm text-gray-900">{a.name}</div>
                  <button
                    onClick={() => removeAccount(a.id)}
                    className="rounded-xl border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50 text-red-600"
                  >
                    remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Add expense */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-3 text-gray-900">Add expense</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addExpense(expAccountId || accounts[0]?.id || '', expAmount, expNote);
            }}
            className="grid gap-3 sm:grid-cols-[200px_1fr_200px_auto]"
          >
            <select
              value={expAccountId}
              onChange={(e) => setExpAccountId(e.target.value)}
              className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            >
              <option value="" disabled>Select account</option>
              {accounts.map((a: Account) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder="Note (optional)"
              className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            />
            <input
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Amount"
              inputMode="decimal"
              className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            />
            <button
              type="submit"
              className="rounded-xl bg-fuchsia-600 text-white px-4 py-2 text-sm font-medium shadow-sm hover:bg-fuchsia-700"
            >
              Add
            </button>
          </form>
        </section>

        {/* Transactions */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-2 sm:p-3">
          {txs.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">No transactions yet.</div>
          ) : (
            <ul className="divide-y divide-gray-200">
              {txs.map((t: Tx) => {
                const acc = accounts.find((a: Account) => a.id === t.accountId);
                return (
                  <li key={t.id} className="p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm text-gray-900 truncate">{t.note || '(no note)'}</div>
                        <div className="text-[11px] text-gray-500">
                          {acc?.name || 'Unknown'} • {new Date(t.date).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-sm font-medium text-red-600">{formatCurrency(t.amount)}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </Layout>
  );
}
