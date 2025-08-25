import Head from 'next/head';
import Layout from '../components/Layout';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useHouseholdId } from '@/lib/useHouseholdId';
import useSWR from 'swr';
import ListPicker from '@/components/ListPicker';

type Item = {
  id: string;
  title: string;
  qty?: string;
  notes?: string;
  status: 'ACTIVE' | 'DONE';
  createdAt?: string;
  updatedAt?: string;
  doneAt?: string;
  createdBy?: { id: string; name: string | null; email: string };
  doneBy?: { id: string; name: string | null; email: string } | null;
};

const fetcher = (url: string) =>
  fetch(url, { credentials: 'include' }).then((r) => r.json());
const newId = () => Math.random().toString(36).slice(2, 10);

export default function ShoppingPage() {
  const { status } = useSession();
  const { householdId, loading: hidLoading, error: hidError } = useHouseholdId();

  if (status === 'loading' || hidLoading) {
    return (
      <Layout>
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-gray-500">
          Loading…
        </div>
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

function ShoppingCore({
  householdId,
  hidError,
}: {
  householdId: string;
  hidError?: string | null;
}) {
  const [listId, setListId] = useState<string | null>(null);

  const {
    data: listsData,
    isLoading: listsLoading,
  } = useSWR('/api/shopping/lists', fetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: true,
    keepPreviousData: true,
  });

  useEffect(() => {
    if (!listId && listsData?.lists?.length) {
      const firstActive = listsData.lists.find((l: any) => !l.archivedAt);
      setListId((firstActive ?? listsData.lists[0]).id);
    }
  }, [listsData, listId]);

  const {
    data,
    isLoading: itemsLoading,
    isValidating,
    mutate,
  } = useSWR(
    listId ? `/api/shopping/items?listId=${encodeURIComponent(listId)}` : null,
    fetcher,
    {
      refreshInterval: 4000,
      revalidateOnFocus: true,
      revalidateOnReconnect: true,
      keepPreviousData: true,
    }
  );

  const items: Item[] = (data?.items ?? []) as Item[];

  const [t, setT] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [sort, setSort] = useState<'new' | 'alpha'>('new');

  const displayName = (u?: { name: string | null; email: string } | null) =>
    (u?.name?.trim() || u?.email || 'Someone');
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '');

  const visible = useMemo(() => {
    let list = [...items];
    if (filter === 'active') list = list.filter((i) => i.status !== 'DONE');
    if (filter === 'done') list = list.filter((i) => i.status === 'DONE');
    if (sort === 'alpha')
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    else
      list.sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(
          a.updatedAt || a.createdAt || ''
        )
      );
    return list;
  }, [items, filter, sort]);

  const loading = listsLoading || itemsLoading;

  async function addItem(title: string, qty?: string) {
    if (!listId) return;
    const optimistic: Item = {
      id: `temp_${newId()}`,
      title: title.trim(),
      qty: qty?.trim() || '',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: { id: 'me', name: 'You', email: '' },
    };
    mutate({ items: [optimistic, ...(data?.items || [])] }, { revalidate: false });
    await fetch('/api/shopping/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ listId, title, qty }),
    });
    mutate();
  }

  async function toggle(id: string, done: boolean) {
    await fetch(`/api/shopping/items/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status: done ? 'DONE' : 'ACTIVE' }),
    });
    mutate();
  }

  async function remove(id: string) {
    await fetch(`/api/shopping/items/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    mutate();
  }

  async function update(id: string, patch: Partial<Item>) {
    await fetch(`/api/shopping/items/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    mutate();
  }

  async function clearDone() {
    if (!listId) return;
    await fetch(`/api/shopping/items/clear-done`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ listId }),
    });
    mutate();
  }

  function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    const title = t.trim();
    if (!title || !listId) return;
    addItem(title, q);
    setT('');
    setQ('');
  }

  return (
    <Layout>
      <Head>
        <title>Shopping – Houseflow</title>
      </Head>

      {/* gradient header (smaller padding on phones) */}
      <section className="px-4 sm:px-6 mt-4">
        <div className="max-w-screen-md mx-auto rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-4 sm:p-7 shadow">
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div>
              <h1 className="text-lg sm:text-2xl font-semibold">Household Shopping</h1>
              <p className="mt-1 text-xs sm:text-sm text-white/80">
                Shared list for this household.
              </p>
              <div className="mt-2 text-[10px] sm:text-xs text-white/80 break-all">
                Household:&nbsp;<span className="font-mono">{householdId}</span>
              </div>
              {hidError && <div className="mt-2 text-xs text-rose-100">{hidError}</div>}
              <div className="mt-2 text-[10px] sm:text-[11px]">
                {loading ? 'Loading…' : isValidating ? 'Syncing…' : 'Up to date'}
              </div>
            </div>
            <button
              onClick={() => mutate()}
              className="rounded-xl border border-white/40 bg-white/15 px-3 py-1.5 text-xs hover:bg-white/20"
              title="Refresh from server"
            >
              Refresh
            </button>
          </div>
        </div>
      </section>

      <main className="px-4 sm:px-6 my-6">
        <div className="max-w-screen-md mx-auto grid gap-4 sm:gap-6">
          {/* list picker */}
          <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold mb-3 text-gray-900">List</h2>
            <ListPicker selectedId={listId} onChange={(id) => setListId(id)} />
          </section>

          {/* quick add (bigger tap targets) */}
          <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold mb-3 text-gray-900">Add item</h2>
            <form
              onSubmit={submitQuick}
              className="grid gap-2 sm:gap-3 sm:grid-cols-[1fr_180px_auto]"
            >
              <input
                value={t}
                onChange={(e) => setT(e.target.value)}
                placeholder="What do we need?"
                className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm min-h-[44px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Qty / size (optional)"
                className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm min-h-[44px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
              />
              <button
                type="submit"
                disabled={!listId}
                className="rounded-xl bg-fuchsia-600 text-white px-4 py-2 text-sm font-medium shadow-sm min-h-[44px] hover:bg-fuchsia-700 disabled:opacity-60"
              >
                Add
              </button>
            </form>
          </section>

          {/* controls — compress on mobile */}
          <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:items-center">
              <div className="flex items-center gap-2">
                <label className="text-sm">Filter</label>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as typeof filter)}
                  className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm min-h-[40px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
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
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm min-h-[40px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                >
                  <option value="new">Newest first</option>
                  <option value="alpha">A → Z</option>
                </select>
              </div>

              <div className="flex gap-2 sm:justify-end">
                <button
                  onClick={clearDone}
                  disabled={!listId}
                  className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm min-h-[40px] hover:bg-gray-50 disabled:opacity-60"
                >
                  Clear purchased
                </button>
                <button
                  onClick={() => mutate()}
                  className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm min-h-[40px] hover:bg-gray-50"
                >
                  Refresh
                </button>
              </div>
            </div>
          </section>

          {/* list */}
          <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-1 sm:p-3">
            {visible.length === 0 ? (
              <div className="p-6 text-sm text-gray-500">
                {listId
                  ? 'Nothing here yet — add your first item above.'
                  : 'Create or pick a list above to get started.'}
              </div>
            ) : (
              <ul className="divide-y divide-gray-200">
                {visible.map((item) => (
                  <li key={item.id} className="p-3 sm:p-4 flex items-start gap-3">
                    <button
                      onClick={() => toggle(item.id, item.status !== 'DONE')}
                      className={`mt-0.5 h-6 w-6 rounded border flex items-center justify-center ${
                        item.status === 'DONE'
                          ? 'bg-emerald-500 border-emerald-500'
                          : 'bg-white border-gray-300'
                      }`}
                      title={
                        item.status === 'DONE'
                          ? 'Mark as not purchased'
                          : 'Mark as purchased'
                      }
                    >
                      {item.status === 'DONE' ? (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4 text-white"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-7.364 7.364a1 1 0 01-1.414 0L3.293 9.535a1 1 0 111.414-1.414l3.222 3.222 6.657-6.657a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      ) : null}
                    </button>

                    <div className="flex-1 min-w-0">
                      <input
                        value={item.title}
                        onChange={(e) => update(item.id, { title: e.target.value })}
                        className={`w-full border-0 bg-transparent p-0 text-base sm:text-lg focus:outline-none ${
                          item.status === 'DONE'
                            ? 'line-through text-gray-400'
                            : 'text-gray-900'
                        }`}
                      />
                      <div className="mt-1 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        <input
                          value={item.qty || ''}
                          onChange={(e) => update(item.id, { qty: e.target.value })}
                          placeholder="Qty"
                          className="rounded-lg border border-gray-300 bg-white px-2 py-2 text-xs sm:text-sm min-h-[38px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                        />
                        <input
                          value={item.notes || ''}
                          onChange={(e) => update(item.id, { notes: e.target.value })}
                          placeholder="Notes"
                          className="rounded-lg border border-gray-300 bg-white px-2 py-2 text-xs sm:text-sm min-h-[38px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60 sm:flex-1"
                        />
                      </div>

                      <div className="mt-1 text-[11px] text-gray-500 space-x-1">
                        <span>
                          Added by {displayName(item.createdBy)}
                          {item.createdAt ? ` on ${when(item.createdAt)}` : ''}
                        </span>
                        {item.status === 'DONE' && (
                          <>
                            <span>•</span>
                            <span>
                              Done by {displayName(item.doneBy)}
                              {item.doneAt ? ` at ${when(item.doneAt)}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => remove(item.id)}
                      className="self-center rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm hover:bg-gray-50 text-red-600 min-h-[38px]"
                    >
                      remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </Layout>
  );
}
