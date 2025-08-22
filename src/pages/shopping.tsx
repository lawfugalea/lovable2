// src/pages/shopping.tsx
import Head from 'next/head';
import Layout from '../components/Layout';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useHouseholdId } from '@/lib/useHouseholdId';
import { usePageState } from '@/hooks/usePageState';

type Item = {
  id: string;
  title: string;
  qty?: string;
  notes?: string;
  done?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type ShoppingState = {
  items: Item[];
  filter: 'all' | 'active' | 'done';
  sort: 'new' | 'alpha';
};

const newId = () => Math.random().toString(36).slice(2, 10);

export default function ShoppingPage() {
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

  return <ShoppingCore householdId={householdId} hidError={hidError} />;
}

function ShoppingCore({ householdId, hidError }: { householdId: string; hidError?: string | null }) {
  // local UI (seed)
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState<ShoppingState['filter']>('all');
  const [sort, setSort] = useState<ShoppingState['sort']>('new');

  const { value, setValue, loading, saving, error, saveNow } = usePageState<ShoppingState>({
    householdId,
    page: 'shopping',
    initial: { items, filter, sort },
    saveDelayMs: 600,
  });

  // hydrate once from server
  useEffect(() => {
    if (loading) return;
    if (value?.items) setItems(value.items);
    if (value?.filter) setFilter(value.filter);
    if (value?.sort) setSort(value.sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // push changes (debounced in hook)
  useEffect(() => {
    if (loading) return;
    setValue({ items, filter, sort });
  }, [loading, items, filter, sort, setValue]);

  // derived
  const visible = useMemo(() => {
    let list = [...items];
    if (filter === 'active') list = list.filter(i => !i.done);
    if (filter === 'done') list = list.filter(i => i.done);
    if (sort === 'alpha') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    else list.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
    return list;
  }, [items, filter, sort]);

  // mutators
  function addItem(title: string, qty?: string) {
    const now = new Date().toISOString();
    setItems(prev => [
      { id: newId(), title: title.trim(), qty: qty?.trim() || '', done: false, createdAt: now, updatedAt: now },
      ...prev,
    ]);
  }
  function toggle(id: string) {
    const now = new Date().toISOString();
    setItems(prev => prev.map(i => (i.id === id ? { ...i, done: !i.done, updatedAt: now } : i)));
  }
  function remove(id: string) {
    setItems(prev => prev.filter(i => i.id !== id));
  }
  function update(id: string, patch: Partial<Item>) {
    const now = new Date().toISOString();
    setItems(prev => prev.map(i => (i.id === id ? { ...i, ...patch, updatedAt: now } : i)));
  }
  function clearDone() {
    setItems(prev => prev.filter(i => !i.done));
  }
  function resetList() {
    setItems([]);
  }

  // quick add form state
  const [t, setT] = useState('');
  const [q, setQ] = useState('');

  function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    const title = t.trim();
    if (!title) return;
    addItem(title, q);
    setT(''); setQ('');
  }

  return (
    <Layout>
      <Head><title>Shopping – Houseflow</title></Head>

      {/* header */}
      <section className="mx-4 sm:mx-6 mt-4 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-6 sm:p-7 shadow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Household Shopping</h1>
            <p className="mt-1 text-sm/relaxed text-white/80">Shared list for this household.</p>
            <div className="mt-2 text-xs text-white/80">
              Household:&nbsp;<span className="font-mono">{householdId}</span>
            </div>
            {hidError && <div className="mt-2 text-xs text-rose-100">{hidError}</div>}
            <div className="mt-2 text-[11px]">
              {loading ? 'Loading…' : saving ? 'Saving…' : error ? <span className="text-rose-100">{error}</span> : 'All changes saved'}
            </div>
          </div>
          <button
            onClick={() => saveNow()}
            className="rounded-xl border border-white/40 bg-white/15 px-3 py-1.5 text-xs hover:bg-white/20"
            title="Persist current values"
          >
            Save now
          </button>
        </div>
      </section>

      <main className="mx-4 sm:mx-6 my-6 grid gap-6">
        {/* quick add */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-3 text-gray-900">Add item</h2>
          <form onSubmit={submitQuick} className="grid gap-3 sm:grid-cols-[1fr_160px_auto]">
            <input
              value={t}
              onChange={e => setT(e.target.value)}
              placeholder="What do we need?"
              className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Qty / size (optional)"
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

        {/* controls */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-sm">Filter</label>
              <select
                value={filter}
                onChange={e => setFilter(e.target.value as ShoppingState['filter'])}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="done">Purchased</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm">Sort</label>
              <select
                value={sort}
                onChange={e => setSort(e.target.value as ShoppingState['sort'])}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
              >
                <option value="new">Newest first</option>
                <option value="alpha">A → Z</option>
              </select>
            </div>

            <div className="sm:ml-auto flex items-center gap-2">
              <button
                onClick={clearDone}
                className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs hover:bg-gray-50"
              >
                Clear purchased
              </button>
              <button
                onClick={resetList}
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700 hover:bg-red-100"
              >
                Reset list
              </button>
            </div>
          </div>
        </section>

        {/* list */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-2 sm:p-3">
          {visible.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">Nothing here yet — add your first item above.</div>
          ) : (
            <ul className="divide-y divide-gray-200">
              {visible.map(item => (
                <li key={item.id} className="p-3 sm:p-4 flex items-start gap-3">
                  <button
                    onClick={() => toggle(item.id)}
                    className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center ${
                      item.done ? 'bg-emerald-500 border-emerald-500' : 'bg-white border-gray-300'
                    }`}
                    title={item.done ? 'Mark as not purchased' : 'Mark as purchased'}
                  >
                    {item.done ? (
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-white" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-7.364 7.364a1 1 0 01-1.414 0L3.293 9.535a1 1 0 111.414-1.414l3.222 3.222 6.657-6.657a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    ) : null}
                  </button>

                  <div className="flex-1 min-w-0">
                    <input
                      value={item.title}
                      onChange={e => update(item.id, { title: e.target.value })}
                      className={`w-full border-0 bg-transparent p-0 text-sm sm:text-base focus:outline-none ${item.done ? 'line-through text-gray-400' : 'text-gray-900'}`}
                    />
                    <div className="mt-1 flex flex-wrap gap-2">
                      <input
                        value={item.qty || ''}
                        onChange={e => update(item.id, { qty: e.target.value })}
                        placeholder="Qty"
                        className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                        style={{ minWidth: 90 }}
                      />
                      <input
                        value={item.notes || ''}
                        onChange={e => update(item.id, { notes: e.target.value })}
                        placeholder="Notes"
                        className="flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-gray-500">
                      {item.updatedAt ? `Updated ${new Date(item.updatedAt).toLocaleString()}` : ''}
                    </div>
                  </div>

                  <button
                    onClick={() => remove(item.id)}
                    className="self-center rounded-xl border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50 text-red-600"
                  >
                    remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </Layout>
  );
}
