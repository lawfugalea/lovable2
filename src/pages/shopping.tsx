import Head from 'next/head';
import Layout from '../components/Layout';
import { useEffect, useMemo, useRef, useState } from 'react';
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

const suggestFetcher = (u: string) =>
  fetch(u, { credentials: 'include' }).then((r) => r.json());

// POST fetcher for estimates (titles -> { priceCents, name, url })
const estimateFetcher = async (_key: string, titlesKey: string) => {
  const titles = titlesKey.split('||');
  const res = await fetch('/api/prices/estimate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ titles }),
  });
  if (!res.ok) throw new Error('estimate failed');
  return res.json() as Promise<{
    results: Record<string, { priceCents: number | null; name: string | null; url: string | null }>;
  }>;
};

const newId = () => Math.random().toString(36).slice(2, 10);

// Suggest result type (support both {items} and {results})
type SuggestEntry = {
  id: string;
  title: string;
  store: string;
  price: string | null;
  nowCents?: number | null;
  wasCents?: number | null;
  unit?: string | null;
  imageUrl?: string;
  url: string;
};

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

  // --- Local overlays for instant price + image (keyed by title) ---
  const [localPriceByTitle, setLocalPriceByTitle] = useState<
    Record<string, { priceCents: number; url: string | null; name: string | null }>
  >({});
  const [imageByTitle, setImageByTitle] = useState<Record<string, string>>({});

  // --- Selected suggestion to carry into Add ---
  const [picked, setPicked] = useState<{
    productId: string;
    title: string; // used as name for tooltip
    nowCents?: number | null;
    url?: string | null;
    imageUrl?: string | null;
  } | null>(null);

  // autocomplete state
  const [showSug, setShowSug] = useState(false);
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(t.trim()), 200);
    return () => clearTimeout(id);
  }, [t]);

  const { data: suggestData } = useSWR(
    debouncedQ.length >= 2
      ? `/api/prices/suggest?q=${encodeURIComponent(debouncedQ)}`
      : null,
    suggestFetcher,
    { keepPreviousData: true }
  );

  // Support both {items} and {results} payload shapes
  const suggestions: SuggestEntry[] = useMemo(() => {
    const raw = suggestData?.items ?? suggestData?.results ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [suggestData]);

  // ===== price estimates for current list =====
  const titlesForEstimate = useMemo(() => {
    const unique = Array.from(
      new Set(items.map((i) => (i.title || '').trim()).filter(Boolean))
    );
    return unique;
  }, [items]);

  const estimateKey =
    titlesForEstimate.length > 0 ? ['estimate', titlesForEstimate.join('||')] : null;

  const { data: estimateData } = useSWR(
    estimateKey as any,
    estimateKey ? estimateFetcher : null,
    {
      refreshInterval: 15000,
      revalidateOnFocus: true,
      keepPreviousData: true,
    }
  );

  const priceMapFromEstimator: Record<
    string,
    { priceCents: number | null; name: string | null; url: string | null }
  > = useMemo(() => estimateData?.results ?? {}, [estimateData]);

  // --- Effective price map includes name for tooltip ---
  const effectivePriceByTitle: Record<
    string,
    { priceCents: number | null; url: string | null; name: string | null }
  > = useMemo(() => {
    const merged: Record<
      string,
      { priceCents: number | null; url: string | null; name: string | null }
    > = { ...priceMapFromEstimator };
    for (const [title, v] of Object.entries(localPriceByTitle)) {
      merged[title] = {
        priceCents: v.priceCents,
        url: v.url ?? merged[title]?.url ?? null,
        name: v.name ?? merged[title]?.name ?? null,
      };
    }
    return merged;
  }, [priceMapFromEstimator, localPriceByTitle]);

  // helpers
  const displayName = (u?: { name: string | null; email: string } | null) =>
    u?.name?.trim() || u?.email || 'Someone';
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '');

  const parseQty = (raw?: string) => {
    if (!raw) return 1;
    const s = raw.trim();
    const m = s.match(/^(\d+(?:[.,]\d+)?)/);
    if (!m) return 1;
    const n = Number(m[1].replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 1;
  };

  const formatEuro = (cents?: number | null) =>
    cents != null ? `€${(cents / 100).toFixed(2)}` : '';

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

  // compute total for visible items (only those with a price)
  const totalCents = useMemo(() => {
    return visible.reduce((sum, it) => {
      const key = (it.title || '').trim();
      const est = effectivePriceByTitle[key];
      const unitPrice = est?.priceCents ?? null;
      if (!unitPrice) return sum;
      const qty = parseQty(it.qty);
      return sum + Math.round(unitPrice * qty);
    }, 0);
  }, [visible, effectivePriceByTitle]);

  async function addItem(title: string, qty?: string) {
    if (!listId) return;

    const pickedForTitle =
      picked && picked.title.toLowerCase().trim() === title.toLowerCase().trim()
        ? picked
        : null;

    const optimistic: Item = {
      id: `temp_${newId()}`,
      title: title.trim(),
      qty: qty?.trim() || '',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: { id: 'me', name: 'You', email: '' },
    };

    // Optimistic UI insert
    mutate({ items: [optimistic, ...(data?.items || [])] }, { revalidate: false });

    // Overlay local price & image immediately (no flicker)
    if (pickedForTitle?.nowCents) {
      setLocalPriceByTitle((p) => ({
        ...p,
        [optimistic.title]: {
          priceCents: pickedForTitle.nowCents!,
          url: pickedForTitle.url ?? null,
          name: pickedForTitle.title ?? null,
        },
      }));
    }
    if (pickedForTitle?.imageUrl) {
      setImageByTitle((prev) => ({ ...prev, [optimistic.title]: pickedForTitle.imageUrl! }));
    }

    // POST to server with non-persistent hints (server may ignore)
    await fetch('/api/shopping/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        listId,
        title,
        qty,
        priceProductId: pickedForTitle?.productId,
        priceCents: pickedForTitle?.nowCents,
        imageUrl: pickedForTitle?.imageUrl,
        url: pickedForTitle?.url,
      }),
    });

    // Revalidate to get real id; estimator SWR keeps running in background
    mutate();

    // Clear input & picked state
    setT('');
    setQ('');
    setPicked(null);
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
  }

  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <Layout>
      <Head>
        <title>Shopping – Houseflow</title>
      </Head>

      {/* header */}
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

          {/* quick add with autocomplete */}
          <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold mb-3 text-gray-900">Add item</h2>
            <form
              onSubmit={submitQuick}
              className="grid gap-2 sm:gap-3 sm:grid-cols-[1fr_180px_auto]"
            >
              <div className="relative">
                <input
                  ref={inputRef}
                  value={t}
                  onChange={(e) => {
                    setT(e.target.value);
                    setShowSug(true);
                    setPicked(null); // typing cancels previous pick
                  }}
                  onFocus={() => setShowSug(true)}
                  onBlur={() => setTimeout(() => setShowSug(false), 120)}
                  placeholder="What do we need?"
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm min-h-[44px] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                  autoComplete="off"
                />
                {showSug && suggestions.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full rounded-xl border border-gray-200 bg-white shadow-lg max-h-72 overflow-auto">
                    {suggestions.map((s) => (
                      <button
                        type="button"
                        key={s.id + s.url}
                        className="w-full text-left px-3 py-2 hover:bg-gray-50 flex items-center gap-3"
                        onClick={() => {
                          setT(s.title);
                          if (s.unit && !q) setQ(s.unit);
                          setPicked({
                            productId: s.id,
                            title: s.title,
                            nowCents: s.nowCents ?? null,
                            url: s.url ?? null,
                            imageUrl: s.imageUrl ?? null,
                          });
                          setShowSug(false);
                          inputRef.current?.focus();
                        }}
                      >
                        {s.imageUrl ? (
                          <img
                            src={s.imageUrl}
                            alt=""
                            className="h-8 w-8 rounded object-contain bg-white"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded bg-gray-100" />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm text-gray-900 truncate">
                            {s.title}
                          </div>
                          <div className="text-[11px] text-gray-500 truncate">
                            {s.store}
                            {s.price ? ` • ${s.price}` : ''}
                            {s.unit ? ` • ${s.unit}` : ''}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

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

          {/* controls */}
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
              <>
                <ul className="divide-y divide-gray-200">
                  {visible.map((item) => {
                    const key = (item.title || '').trim();
                    const est = effectivePriceByTitle[key];
                    const unitPrice = est?.priceCents ?? null;
                    const qtyNum = parseQty(item.qty);
                    const lineTotal = unitPrice ? unitPrice * qtyNum : null;
                    const thumb = imageByTitle[key];

                    return (
                      <li key={item.id} className="p-3 sm:p-4 flex items-start gap-3">
                        {/* thumb (if we have one) */}
                        {thumb ? (
                          <img
                            src={thumb}
                            alt=""
                            className="h-10 w-10 rounded-lg object-contain bg-white border border-gray-200"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-gray-100 border border-gray-200" />
                        )}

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
                          <div className="flex items-start gap-2">
                            <input
                              value={item.title}
                              onChange={(e) => {
                                const newTitle = e.target.value;
                                // overlays are keyed by title; we won't migrate them on rename
                                update(item.id, { title: newTitle });
                              }}
                              className={`w-full border-0 bg-transparent p-0 text-base sm:text-lg focus:outline-none ${
                                item.status === 'DONE'
                                  ? 'line-through text-gray-400'
                                  : 'text-gray-900'
                              }`}
                            />

                            {/* price pill with name tooltip */}
                            {unitPrice != null && (
                              <div
                                className="shrink-0 rounded-full bg-fuchsia-50 text-fuchsia-700 px-2 py-1 text-[11px] border border-fuchsia-200"
                                title={est?.name || est?.url || ''}
                              >
                                {formatEuro(unitPrice)}
                                {qtyNum > 1 ? ` × ${qtyNum}` : ''}
                                {lineTotal && qtyNum > 1 ? ` = ${formatEuro(lineTotal)}` : ''}
                              </div>
                            )}
                          </div>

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
                    );
                  })}
                </ul>

                {/* footer total */}
                <div className="p-4 sm:p-5 flex items-center justify-between">
                  <div className="text-xs text-gray-500">
                    {visible.length} item{visible.length === 1 ? '' : 's'}
                  </div>
                  <div className="rounded-2xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white px-4 py-2 text-sm font-semibold shadow">
                    Total {formatEuro(totalCents)}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </Layout>
  );
}
