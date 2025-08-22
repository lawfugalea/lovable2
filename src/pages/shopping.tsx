import Head from 'next/head';
import Layout from '@/components/Layout';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { useHouseholdId } from '@/lib/useHouseholdId';
import usePageState from '@/hooks/usePageState';

type CreatedBy = { id?: string; email?: string };
type Item = {
  id: string;
  title: string;
  qty?: string;
  notes?: string;
  tags?: string[];
  done?: boolean;
  listId: string;
  createdAt?: string;
  updatedAt?: string;
  purchasedAt?: string | null;
  createdBy?: CreatedBy;
};

type List = { id: string; name: string; emoji?: string };

type ShoppingState = {
  lists: List[];
  activeListId: string;
  items: Item[];
  filter: 'all' | 'active' | 'done';
  sort: 'new' | 'alpha';
};

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2, 10));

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
  const { data: session } = useSession();
  const userEmail = session?.user?.email || '';
  const userId = (session as any)?.user?.id as string | undefined;

  // seed with a default list on first run
  const seedListId = newId();
  const seed: ShoppingState = {
    lists: [{ id: seedListId, name: 'Groceries', emoji: '🛒' }],
    activeListId: seedListId,
    items: [],
    filter: 'all',
    sort: 'new',
  };

  const { value, setValue, loading, saving, error, saveNow } = usePageState<ShoppingState>({
    householdId,
    page: 'shopping',
    initial: seed,
    saveDelayMs: 600,
    localKey: 'houseflow_shopping_v2',
    liveIntervalMs: 2000, // live refresh for everyone
  });

  // local mirrors for snappy UI
  const [lists, setLists] = useState<List[]>(seed.lists);
  const [activeListId, setActiveListId] = useState<string>(seed.activeListId);
  const [items, setItems] = useState<Item[]>(seed.items);
  const [filter, setFilter] = useState<ShoppingState['filter']>('all');
  const [sort, setSort] = useState<ShoppingState['sort']>('new');

  // hydrate once from server
  useEffect(() => {
    if (loading) return;
    if (value?.lists?.length) setLists(value.lists);
    if (value?.activeListId) setActiveListId(value.activeListId);
    if (value?.items) setItems(value.items);
    if (value?.filter) setFilter(value.filter);
    if (value?.sort) setSort(value.sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // persist (debounced by hook)
  useEffect(() => {
    if (loading) return;
    setValue({ lists, activeListId, items, filter, sort });
  }, [loading, lists, activeListId, items, filter, sort, setValue]);

  // derived / selectors
  const activeList = useMemo(
    () => lists.find((l: List) => l.id === activeListId) || lists[0],
    [lists, activeListId]
  );

  const visible = useMemo(() => {
    const scoped = items.filter((i: Item) => i.listId === (activeList?.id || ''));
    let list = scoped;
    if (filter === 'active') list = list.filter((i: Item) => !i.done);
    if (filter === 'done') list = list.filter((i: Item) => i.done);
    if (sort === 'alpha') list.sort((a: Item, b: Item) => (a.title || '').localeCompare(b.title || ''));
    else list.sort((a: Item, b: Item) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
    return list;
  }, [items, activeList, filter, sort]);

  // list ops
  function addList(name = 'New List', emoji = '📝') {
    const id = newId();
    setLists((prev: List[]) => [...prev, { id, name: name.trim(), emoji }]);
    setActiveListId(id);
  }
  function renameList(id: string, name: string) {
    setLists((prev: List[]) => prev.map((l: List) => (l.id === id ? { ...l, name: name.trim() || l.name } : l)));
  }
  function deleteList(id: string) {
    if (lists.length <= 1) return; // keep at least one
    const nextLists = lists.filter((l: List) => l.id !== id);
    const fallback = nextLists[0]?.id || newId();
    setItems((prev: Item[]) => prev.map((i: Item) => (i.listId === id ? { ...i, listId: fallback } : i)));
    setLists(nextLists.length ? nextLists : [{ id: fallback, name: 'List', emoji: '📝' }]);
    if (activeListId === id) setActiveListId(fallback);
  }
  function setActive(id: string) {
    setActiveListId(id);
  }

  // item ops
  function addItemRaw(title: string, qty?: string, notes?: string, tags?: string[]) {
    if (!activeList) return;
    const now = new Date().toISOString();
    const it: Item = {
      id: newId(),
      title: title.trim(),
      qty: (qty || '').trim(),
      notes: (notes || '').trim(),
      tags: tags?.length ? tags : [],
      done: false,
      listId: activeList.id,
      createdAt: now,
      updatedAt: now,
      purchasedAt: null,
      createdBy: { id: userId, email: userEmail },
    };
    setItems((prev: Item[]) => [it, ...prev]);
  }

  function toggle(id: string) {
    const now = new Date().toISOString();
    setItems((prev: Item[]) => prev.map((i: Item) => (i.id === id ? { ...i, done: !i.done, purchasedAt: !i.done ? now : null, updatedAt: now } : i)));
  }
  function remove(id: string) {
    setItems((prev: Item[]) => prev.filter((i: Item) => i.id !== id));
  }
  function update(id: string, patch: Partial<Item>) {
    const now = new Date().toISOString();
    setItems((prev: Item[]) => prev.map((i: Item) => (i.id === id ? { ...i, ...patch, updatedAt: now } : i)));
  }
  function clearDone() {
    if (!activeList) return;
    setItems((prev: Item[]) => prev.filter((i: Item) => !(i.done && i.listId === activeList.id)));
  }
  function resetList() {
    if (!activeList) return;
    setItems((prev: Item[]) => prev.filter((i: Item) => i.listId !== activeList.id));
  }
  function markAllPurchased() {
    if (!activeList) return;
    const now = new Date().toISOString();
    setItems((prev: Item[]) => prev.map((i: Item) => (i.listId === activeList.id ? { ...i, done: true, purchasedAt: now, updatedAt: now } : i)));
  }

  // quick-add parser: "2x tomatoes #veg @Lidl" => qty="2x", title="tomatoes", tags=["veg"], notes="@Lidl"
  function parseQuick(input: string): { title: string; qty?: string; notes?: string; tags?: string[] } {
    let s = input.trim();
    const tags: string[] = [];
    s = s.replace(/(^|\s)#([a-z0-9_-]+)/gi, (_m, _sp, t) => {
      tags.push(t);
      return ' ';
    }).replace(/\s+/g, ' ').trim();

    let qty = '';
    const mQty = s.match(/^(\d+\s?(x|pcs|kg|g|l|ml))\s+/i);
    if (mQty) {
      qty = mQty[1];
      s = s.slice(mQty[0].length);
    }

    let notes = '';
    const atIdx = s.lastIndexOf('@');
    if (atIdx > 0) {
      notes = s.slice(atIdx).trim();
      s = s.slice(0, atIdx).trim();
    }

    return { title: s, qty, notes, tags };
  }

  // quick add form state
  const [t, setT] = useState<string>('');
  const [q, setQ] = useState<string>('');

  function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    const raw = t.trim();
    if (!raw) return;
    if (q.trim()) {
      addItemRaw(raw, q);
    } else {
      const parsed = parseQuick(raw);
      if (!parsed.title) return;
      addItemRaw(parsed.title, parsed.qty, parsed.notes, parsed.tags);
    }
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

        {/* list chips */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-3 sm:p-4">
          <div className="flex flex-wrap gap-2">
            {lists.map((l: List) => (
              <button
                key={l.id}
                onClick={() => setActive(l.id)}
                className={`px-3 py-1.5 rounded-xl border text-sm shadow-sm ${
                  l.id === activeListId
                    ? 'bg-fuchsia-600 text-white border-fuchsia-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
                title="Switch list"
              >
                <span className="mr-1">{l.emoji || '📝'}</span>
                {l.name}
              </button>
            ))}
            <button
              onClick={() => addList('New List', '📝')}
              className="px-3 py-1.5 rounded-xl border text-sm bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              title="Add a new list"
            >
              + New list
            </button>
          </div>
          {/* rename / delete current list */}
          {activeList && (
            <div className="mt-3 flex items-center gap-2">
              <input
                value={activeList.name}
                onChange={(e) => renameList(activeList.id, e.target.value)}
                className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                style={{ minWidth: 220 }}
              />
              <button
                onClick={() => markAllPurchased()}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-100"
              >
                Mark all purchased
              </button>
              <button
                onClick={() => deleteList(activeList.id)}
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700 hover:bg-red-100"
              >
                Delete list
              </button>
            </div>
          )}
        </section>

        {/* quick add */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-3 text-gray-900">Add item</h2>
          <form onSubmit={submitQuick} className="grid gap-3 sm:grid-cols-[1fr_160px_auto]">
            <input
              value={t}
              onChange={(e) => setT(e.target.value)}
              placeholder='e.g. "2x milk #dairy @Lidl" or just "milk"'
              className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Qty (optional)"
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
                onChange={(e) => setFilter(e.target.value as ShoppingState['filter'])}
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
                onChange={(e) => setSort(e.target.value as ShoppingState['sort'])}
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
              {visible.map((item: Item) => (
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
                    <div className="flex items-center gap-2">
                      <input
                        value={item.title}
                        onChange={(e) => update(item.id, { title: e.target.value })}
                        className={`w-full border-0 bg-transparent p-0 text-sm sm:text-base focus:outline-none ${item.done ? 'line-through text-gray-400' : 'text-gray-900'}`}
                      />
                      {item.tags?.length ? (
                        <div className="flex flex-wrap gap-1">
                          {item.tags.map((tag: string) => (
                            <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 border border-gray-200 text-gray-700">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="mt-1 flex flex-wrap gap-2">
                      <input
                        value={item.qty || ''}
                        onChange={(e) => update(item.id, { qty: e.target.value })}
                        placeholder="Qty"
                        className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                        style={{ minWidth: 90 }}
                      />
                      <input
                        value={item.notes || ''}
                        onChange={(e) => update(item.id, { notes: e.target.value })}
                        placeholder="Notes"
                        className="flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                      />
                    </div>

                    <div className="mt-1 text-[11px] text-gray-500 flex flex-wrap gap-2">
                      {item.createdBy?.email && <span>Added by <span className="font-medium">{item.createdBy.email}</span></span>}
                      {item.updatedAt && <span>• Updated {new Date(item.updatedAt).toLocaleString()}</span>}
                      {item.purchasedAt && <span>• Purchased {new Date(item.purchasedAt).toLocaleString()}</span>}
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
