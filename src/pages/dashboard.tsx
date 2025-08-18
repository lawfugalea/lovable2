import Head from 'next/head';
import Layout from '../components/Layout';
import { useEffect, useMemo, useState } from 'react';

type SplitMethod = 'equal' | 'proportional';
type Earner = { id: string; name: string; salary: number };
type Account = { id: string; name: string; target: number; isSavings?: boolean };

const STORAGE_KEY = 'houseflow_finance_v1';

const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'monthly',  name: 'Monthly Expense', target: 0 },
  { id: 'expenses', name: 'Expenses',        target: 0 },
  { id: 'savings',  name: 'Savings',         target: 0, isSavings: true },
];

const newId = () => Math.random().toString(36).slice(2, 9);
const toMoney = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });

export default function DashboardPage() {
  const [earners, setEarners] = useState<Earner[]>([{ id: newId(), name: 'You', salary: 0 }]);
  const [accounts, setAccounts] = useState<Account[]>(DEFAULT_ACCOUNTS);
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [startingSavings, setStartingSavings] = useState<number>(0);
  const [months, setMonths] = useState<number>(12);

  // Load/save (localStorage)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.earners) setEarners(parsed.earners);
        if (parsed.accounts) setAccounts(parsed.accounts);
        if (parsed.splitMethod) setSplitMethod(parsed.splitMethod);
        if (typeof parsed.startingSavings === 'number') setStartingSavings(parsed.startingSavings);
        if (typeof parsed.months === 'number') setMonths(parsed.months);
      }
    } catch (e) {
      console.warn('Failed to parse saved finance state', e);
    }
  }, []);

  useEffect(() => {
    const blob = { earners, accounts, splitMethod, startingSavings, months };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blob));
  }, [earners, accounts, splitMethod, startingSavings, months]);

  const totalIncome = useMemo(
    () => earners.reduce((s, e) => s + (Number.isFinite(e.salary) ? e.salary : 0), 0),
    [earners]
  );

  // Contribution calculator
  function contributionFor(target: number, earner: Earner) {
    if (target <= 0 || earners.length === 0) return 0;
    if (splitMethod === 'equal') return target / earners.length;
    if (totalIncome <= 0) return 0;
    return target * (earner.salary / totalIncome);
  }

  const savingsAccount = accounts.find(a => a.isSavings);
  const monthlySavings = savingsAccount?.target ?? 0;

  // Projection array
  const projection = useMemo(() => {
    const arr: { month: number; balance: number }[] = [];
    let bal = startingSavings;
    for (let i = 1; i <= Math.max(1, months); i++) {
      bal += monthlySavings; // no interest for v1
      arr.push({ month: i, balance: bal });
    }
    return arr;
  }, [startingSavings, months, monthlySavings]);

  // Helpers to mutate state
  const updateEarner = (id: string, patch: Partial<Earner>) =>
    setEarners(prev => prev.map(e => (e.id === id ? { ...e, ...patch } : e)));

  const removeEarner = (id: string) =>
    setEarners(prev => prev.filter(e => e.id !== id));

  const addEarner = () =>
    setEarners(prev => [...prev, { id: newId(), name: `Member ${prev.length + 1}`, salary: 0 }]);

  const updateAccount = (id: string, patch: Partial<Account>) =>
    setAccounts(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)));

  const removeAccount = (id: string) =>
    setAccounts(prev => prev.filter(a => a.id !== id));

  const addAccount = () =>
    setAccounts(prev => [...prev, { id: newId(), name: `Account ${prev.length + 1}`, target: 0 }]);

  const setAsSavings = (id: string) =>
    setAccounts(prev => prev.map(a => ({ ...a, isSavings: a.id === id })));

  const resetAll = () => {
    setEarners([{ id: newId(), name: 'You', salary: 0 }]);
    setAccounts(DEFAULT_ACCOUNTS);
    setSplitMethod('equal');
    setStartingSavings(0);
    setMonths(12);
  };

  return (
    <Layout>
      <Head><title>Finances – HouseFlow</title></Head>

      <h2 className="text-3xl font-semibold mb-4">Household Finances</h2>
      <p className="mb-6 text-gray-700">
        Enter earners and monthly account targets. Choose a split method to see recommended
        contributions per person. The Savings projection uses the monthly target for the “Savings” account.
      </p>

      {/* Split method */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="font-medium">Split method:</label>
        <select
          className="border rounded px-3 py-2"
          value={splitMethod}
          onChange={(e) => setSplitMethod(e.target.value as SplitMethod)}
        >
          <option value="equal">Equal (50/50, or equal among members)</option>
          <option value="proportional">Proportional (by salary)</option>
        </select>
        <button onClick={resetAll} className="ml-auto border px-3 py-2 rounded hover:bg-gray-100">
          Reset to defaults
        </button>
      </div>

      {/* Earners */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xl font-semibold">Earners</h3>
            <button onClick={addEarner} className="border px-3 py-2 rounded hover:bg-gray-50">Add earner</button>
          </div>
          <div className="space-y-3">
            {earners.map((e) => (
              <div key={e.id} className="flex items-center gap-3">
                <input
                  className="border rounded px-3 py-2 flex-1"
                  value={e.name}
                  onChange={(ev) => updateEarner(e.id, { name: ev.target.value })}
                  placeholder="Name"
                />
                <input
                  type="number"
                  className="border rounded px-3 py-2 w-40"
                  value={e.salary}
                  min={0}
                  onChange={(ev) => updateEarner(e.id, { salary: Number(ev.target.value || 0) })}
                  placeholder="Salary €"
                />
                {earners.length > 1 && (
                  <button onClick={() => removeEarner(e.id)} className="text-sm text-red-600 hover:underline">
                    remove
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 text-sm text-gray-600">Total income: <b>{toMoney(totalIncome)}</b></div>
        </div>

        {/* Accounts */}
        <div className="bg-white rounded-xl shadow p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xl font-semibold">Accounts & Monthly Targets</h3>
            <button onClick={addAccount} className="border px-3 py-2 rounded hover:bg-gray-50">Add account</button>
          </div>
          <div className="space-y-3">
            {accounts.map((a) => (
              <div key={a.id} className="flex items-center gap-3">
                <input
                  className="border rounded px-3 py-2 flex-1"
                  value={a.name}
                  onChange={(ev) => updateAccount(a.id, { name: ev.target.value })}
                  placeholder="Account name"
                />
                <input
                  type="number"
                  className="border rounded px-3 py-2 w-40"
                  value={a.target}
                  min={0}
                  onChange={(ev) => updateAccount(a.id, { target: Number(ev.target.value || 0) })}
                  placeholder="Target €"
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    checked={!!a.isSavings}
                    onChange={() => setAsSavings(a.id)}
                  />
                  Savings
                </label>
                {!a.isSavings && (
                  <button onClick={() => removeAccount(a.id)} className="text-sm text-red-600 hover:underline">
                    remove
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Contributions table */}
      <div className="bg-white rounded-xl shadow p-4 mt-6 overflow-auto">
        <h3 className="text-xl font-semibold mb-3">Recommended Contributions</h3>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left border-b">
              <th className="py-2 pr-4">Account</th>
              {earners.map(e => (<th key={e.id} className="py-2 pr-4">{e.name}</th>))}
              <th className="py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map(a => {
              const perEarner = earners.map(e => contributionFor(a.target, e));
              const total = perEarner.reduce((s, n) => s + n, 0);
              return (
                <tr key={a.id} className="border-b">
                  <td className="py-2 pr-4 font-medium">{a.name}</td>
                  {perEarner.map((n, i) => (<td key={i} className="py-2 pr-4">{toMoney(n)}</td>))}
                  <td className="py-2">{toMoney(total)}</td>
                </tr>
              );
            })}
            {/* totals per earner */}
            <tr className="font-semibold">
              <td className="py-2 pr-4">Total per person</td>
              {earners.map(e => {
                const sum = accounts.reduce((s, a) => s + contributionFor(a.target, e), 0);
                return <td key={e.id} className="py-2 pr-4">{toMoney(sum)}</td>;
              })}
              <td className="py-2">
                {toMoney(accounts.reduce((s, a) => s + a.target, 0))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Savings projection */}
      <div className="bg-white rounded-xl shadow p-4 mt-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="text-xl font-semibold">Savings Projection</h3>
          <div className="flex items-center gap-3 text-sm">
            <label>Starting balance (€)
              <input
                type="number"
                className="border rounded px-2 py-1 ml-2 w-32"
                value={startingSavings}
                min={0}
                onChange={(e) => setStartingSavings(Number(e.target.value || 0))}
              />
            </label>
            <label>Months
              <input
                type="number"
                className="border rounded px-2 py-1 ml-2 w-20"
                value={months}
                min={1}
                onChange={(e) => setMonths(Math.max(1, Number(e.target.value || 1)))}
              />
            </label>
          </div>
        </div>
        <p className="text-gray-600 mb-3">
          Using monthly savings target: <b>{toMoney(monthlySavings)}</b>
        </p>
        <div className="overflow-auto">
          <table className="min-w-[400px] text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="py-2 pr-4">Month</th>
                <th className="py-2">Projected Balance</th>
              </tr>
            </thead>
            <tbody>
              {projection.map(row => (
                <tr key={row.month} className="border-b">
                  <td className="py-2 pr-4">{row.month}</td>
                  <td className="py-2">{toMoney(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
