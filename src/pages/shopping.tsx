// src/pages/shopping.tsx
import Head from 'next/head';
import Layout from '@/components/Layout';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useHouseholdId } from '@/lib/useHouseholdId';
import { usePageState } from '@/hooks/usePageState';

// -----------------------------
// Types
// -----------------------------
type Priority = -1 | 0 | 1;
type SortBy = 'custom' | 'alpha' | 'category' | 'priority';
type SortDir = 'asc' | 'desc';

type Item = {
  id: string;
  name: string;
  qty: number;
  unit?: string;
  category?: string;
  notes?: string;
  priority?: Priority;
  isBought: boolean;
  addedBy: string;           // userId
  addedByName: string;       // snapshot for label
  createdAt: string;         // ISO
  updatedAt: string;         // ISO
  lastUpdatedBy?: string;
  lastUpdatedByName?: string;
};

type List = {
  id: string;
  name: string;
  color?: string;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
  items: Item[];
  sort?: { by: SortBy; dir: SortDir };
  collapsed?: { bought: boolean };
};

type ShoppingV2 = {
  version: 2;
  activeListId: string;
  lists: List[];
};

// Legacy v1 (auto-migrated)
type ShoppingV1 = {
  items: Item[];
  [k: string]: any;
};

// -----------------------------
// Utilities
// -----------------------------
const PAGE_KEY = 'shopping_v2';
const newId = () =>
  Math.random().toString(36).slice(2, 9) + '-' + Date.now().toString(36);
const nowIso = () => new Date().toISOString();

const normalizeName = (s: string) =>
  s.trim().toLowerCase().replace(/\s+/g, ' ');

// parse "2x milk", "3 milk", "milk x2"
function parseAddInput(input: string): { name: string; qty: number } {
  const raw = input.trim();
  if (!raw) return { name: '', qty: 1 };
  // patterns: "2x milk", "2 milk", "milk x2"
  const re1 = /^\s*(\d+)\s*x?\s+(.+)\s*$/i;
  const re2 = /^\s*(.+?)\s*x\s*(\d+)\s*$/i;
  let m = raw.match(re1);
  if (m) return { qty: Math.max(1, parseInt(m[1], 10)), name: m[2].trim() };
  m = raw.match(re2);
  if (m) return { qty: Math.max(1, parseInt(m[2], 10)), name: m[1].trim() };
  return { name: raw, qty: 1 };
}

// Custom sort helpers
function sortItems(items: Item[], sort?: { by: SortBy; dir: SortDir }) {
  if (!sort || sort.by === 'custom') return items;
  const dir = sort.dir === 'desc' ? -1 : 1;
  const clone = [...items];
  if (sort.by === 'alpha') {
    clone.sort((a, b) => a.name.localeCompare(b.name) * dir);
  } else if (sort.by === 'category') {
    clone.sort((a, b) => {
      const ac = (a.category || '').toLowerCase();
      const bc = (b.category || '').toLowerCase();
      if (ac === bc) return a.name.localeCompare(b.name) * dir;
      return ac < bc ? -1 * dir : 1 * dir;
    });
  } else if (sort.by === 'priority') {
    clone.sort((a, b) => {
      const ap = a.priority ?? 0;
      const bp = b.priority ?? 0;
      if (ap === bp) return a.name.localeCompare(b.name) * dir;
      return (ap - bp) * (sort.dir === 'desc' ? -1 : 1);
    });
  }
  return clone;
}

// -----------------------------
// Page Component
// -----------------------------
export default function ShoppingPage() {
  const { status, data: session } = useSession();
  const { householdId, loading: hidLoading, error: hidError } = useHouseholdId();

  // usePageState: persisted per household + page
  const { state, setState, hydrated } = usePageState<ShoppingV2 | ShoppingV1>({
    householdId: householdId || '',
    page: PAGE_KEY,
    localKey: PAGE_KEY,
    initial: null as any,
  });

  // Local UI state
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [renameListId, setRenameListId] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const undoSnapshot = useRef<ShoppingV2 | null>(null);
  const [undoMsg, setUndoMsg] = useState<string | null>(null);

  // Migrate to v2 (or create default) once hydrated + household is ready
  useEffect(() => {
    if (!hydrated || !householdId) return;
    setState((curr) => ensureV2(curr));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, householdId]);

  // Derived session info
  const userId = (session?.user as any)?.id as string | undefined;
  const userName =
    session?.user?.name ||
    session?.user?.email ||
    'You';

  const v2 = useMemo<ShoppingV2 | null>(() => {
    if (!hydrated) return null;
    const migrated = ensureV2(state as any);
    return migrated;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, state]);

  const activeList = useMemo(() => {
    if (!v2) return null;
    return v2.lists.find((l) => l.id === v2.activeListId) || v2.lists[0] || null;
  }, [v2]);

  // Compute whether to show contributor labels:
  // show if there are at least 2 distinct addedBy across ALL lists (proxy for multi-member household)
  const showContributorLabels = useMemo(() => {
    if (!v2) return false;
    const ids = new Set<string>();
    for (const list of v2.lists) {
      for (const it of list.items) ids.add(it.addedBy);
    }
    return ids.size > 1;
  }, [v2]);

  // Apply search + sort to current list
  const { unbought, bought } = useMemo(() => {
    const items = activeList?.items ?? [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? items.filter(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            (it.category || '').toLowerCase().includes(q) ||
            (it.notes || '').toLowerCase().includes(q)
        )
      : items;

    const unb = filtered.filter((i) => !i.isBought);
    const bo = filtered.filter((i) => i.isBought);

    return {
      unbought: sortItems(unb, activeList?.sort),
      bought: sortItems(bo, activeList?.sort),
    };
  }, [activeList, search]);

  // -----------------------------
  // Actions (helpers mutate via setState functional form)
  // -----------------------------
  function withUndo(next: (s: ShoppingV2) => ShoppingV2, msg: string) {
    setState((s) => {
      const curr = ensureV2(s as any);
      undoSnapshot.current = curr;
      setUndoMsg(msg);
      return next(curr);
    });
  }

  function handleUndo() {
    if (!undoSnapshot.current) return;
    const snap = undoSnapshot.current;
    undoSnapshot.current = null;
    setUndoMsg(null);
    setState(() => snap);
  }

  function createList(name: string) {
    const n = name.trim() || 'New List';
    const id = newId();
    const ts = nowIso();
    setState((s) => {
      const curr = ensureV2(s as any);
      const list: List = {
        id,
        name: n,
        createdAt: ts,
        updatedAt: ts,
        items: [],
        sort: { by: 'custom', dir: 'asc' },
        collapsed: { bought: true },
      };
      return {
        ...curr,
        activeListId: id,
        lists: [list, ...curr.lists],
      };
    });
    setNewListName('');
  }

  function renameList(listId: string, newName: string) {
    setState((s) => {
      const curr = ensureV2(s as any);
      return {
        ...curr,
        lists: curr.lists.map((l) =>
          l.id === listId ? { ...l, name: newName.trim() || l.name, updatedAt: nowIso() } : l
        ),
      };
    });
  }

  function switchList(listId: string) {
    setState((s) => {
      const curr = ensureV2(s as any);
      const exists = curr.lists.find((l) => l.id === listId && !l.isArchived);
      if (!exists) return curr;
      return { ...curr, activeListId: listId };
    });
  }

  function archiveList(listId: string) {
    withUndo((curr) => {
      const target = curr.lists.find((l) => l.id === listId);
      if (!target) return curr;
      // Prevent archiving the only list
      const unarchived = curr.lists.filter((l) => !l.isArchived);
      if (unarchived.length <= 1) return curr;

      const lists = curr.lists.map((l) =>
        l.id === listId ? { ...l, isArchived: true, updatedAt: nowIso() } : l
      );

      let activeListId = curr.activeListId;
      if (curr.activeListId === listId) {
        const firstActive = lists.find((l) => !l.isArchived)?.id;
        if (firstActive) activeListId = firstActive;
      }
      return { ...curr, lists, activeListId };
    }, 'List archived. Undo?');
  }

  function restoreList(listId: string) {
    setState((curr) => {
      const v = ensureV2(curr as any);
      const lists = v.lists.map((l) =>
        l.id === listId ? { ...l, isArchived: false, updatedAt: nowIso() } : l
      );
      return { ...v, lists };
    });
  }

  function handleAdd() {
    if (!activeList || !userId) return;
    const { name, qty } = parseAddInput(input);
    if (!name) return;

    const nName = normalizeName(name);
    const ts = nowIso();

    setState((s) => {
      const curr = ensureV2(s as any);
      const lists = curr.lists.map((l) => {
        if (l.id !== activeList.id) return l;

        // Check for duplicate by normalized name
        const existingIdx = l.items.findIndex((it) => normalizeName(it.name) === nName && !it.isBought);
        if (existingIdx >= 0) {
          const it = l.items[existingIdx];
          const updated: Item = {
            ...it,
            qty: Math.max(1, (it.qty || 1) + qty),
            updatedAt: ts,
            lastUpdatedBy: userId,
            lastUpdatedByName: userName,
          };
          const items = [...l.items];
          items[existingIdx] = updated;
          return { ...l, items, updatedAt: ts };
        }

        const item: Item = {
          id: newId(),
          name: name.trim(),
          qty: Math.max(1, qty),
          isBought: false,
          priority: 0,
          addedBy: userId,
          addedByName: userName,
          createdAt: ts,
          updatedAt: ts,
        };
        return { ...l, items: [item, ...l.items], updatedAt: ts };
      });

      return { ...curr, lists };
    });

    setInput('');
  }

  function toggleBought(itemId: string) {
    setState((s) => {
      const curr = ensureV2(s as any);
      const ts = nowIso();
      const lists = curr.lists.map((l) => {
        if (l.id !== curr.activeListId) return l;
        const items = l.items.map((it) =>
          it.id === itemId
            ? { ...it, isBought: !it.isBought, updatedAt: ts, lastUpdatedBy: userId, lastUpdatedByName: userName }
            : it
        );
        return { ...l, items, updatedAt: ts };
      });
      return { ...curr, lists };
    });
  }

  function updateItem(itemId: string, patch: Partial<Item>) {
    setState((s) => {
      const curr = ensureV2(s as any);
      const ts = nowIso();
      const lists = curr.lists.map((l) => {
        if (l.id !== curr.activeListId) return l;
        const items = l.items.map((it) =>
          it.id === itemId
            ? { ...it, ...patch, updatedAt: ts, lastUpdatedBy: userId, lastUpdatedByName: userName }
            : it
        );
        return { ...l, items, updatedAt: ts };
      });
      return { ...curr, lists };
    });
  }

  function removeItem(itemId: string) {
    withUndo((curr) => {
      const lists = curr.lists.map((l) => {
        if (l.id !== curr.activeListId) return l;
        return { ...l, items: l.items.filter((i) => i.id !== itemId), updatedAt: nowIso() };
      });
      return { ...curr, lists };
    }, 'Item removed. Undo?');
  }

  function clearBought() {
    withUndo((curr) => {
      const lists = curr.lists.map((l) => {
        if (l.id !== curr.activeListId) return l;
        return {
          ...l,
          items: l.items.filter((i) => !i.isBought),
          updatedAt: nowIso(),
        };
      });
      return { ...curr, lists };
    }, 'Cleared bought items. Undo?');
  }

  function markAllUnbought() {
    setState((s) => {
      const curr = ensureV2(s as any);
      const ts = nowIso();
      const lists = curr.lists.map((l) => {
        if (l.id !== curr.activeListId) return l;
        return {
          ...l,
          items: l.items.map((i) => (i.isBought ? { ...i, isBought: false, updatedAt: ts } : i)),
          updatedAt: ts,
        };
      });
      return { ...curr, lists };
    });
  }

  function moveItem(itemId: string, direction: -1 | 1) {
    setState((s) => {
      const curr = ensureV2(s as any);
      const lists = curr.lists.map((l) => {
        if (l.id !== curr.activeListId) return l;
        if (l.sort && l.sort.by !== 'custom') return l; // only in custom mode
        const idx = l.items.findIndex((i) => i.id === itemId);
        if (idx < 0) return l;
        // Only reorder within same bought status
        const target = l.items[idx];
        let j = idx + direction;
        while (j >= 0 && j < l.items.length) {
          if (l.items[j].isBought === target.isBought) break;
          j += direction;
        }
        if (j < 0 || j >= l.items.length) return l;
        const items = [...l.items];
        [items[idx], items[j]] = [items[j], items[idx]];
        return { ...l, items, updatedAt: nowIso() };
      });
      return { ...curr, lists };
    });
  }

  function setSort(by: SortBy, dir: SortDir) {
    setState((s) => {
      const curr = ensureV2(s as any);
      const lists = curr.lists.map((l) =>
        l.id === curr.activeListId ? { ...l, sort: { by, dir }, updatedAt: nowIso() } : l
      );
      return { ...curr, lists };
    });
  }

  function setBoughtCollapsed(collapsed: boolean) {
    setState((s) => {
      const curr = ensureV2(s as any);
      const lists = curr.lists.map((l) =>
        l.id === curr.activeListId
          ? { ...l, collapsed: { ...(l.collapsed || {}), bought: collapsed }, updatedAt: nowIso() }
          : l
      );
      return { ...curr, lists };
    });
  }

  // -----------------------------
  // Render
  // -----------------------------
  if (status === 'loading' || hidLoading || !hydrated) {
    return (
      <Layout>
        <div className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">Loading…</div>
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

  if (hidError) {
    return (
      <Layout>
        <div className="p-6 text-red-600">Household error: {String(hidError)}</div>
      </Layout>
    );
  }

  if (!v2 || !activeList) {
    return (
      <Layout>
        <div className="p-6 text-gray-600">Initializing…</div>
      </Layout>
    );
  }

  const archivedLists = v2.lists.filter((l) => l.isArchived);
  const activeLists = v2.lists.filter((l) => !l.isArchived);
  const boughtCollapsed = !!activeList.collapsed?.bought;

  return (
    <Layout>
      <Head><title>Shopping – Houseflow</title></Head>

      {/* Gradient Header */}
      <section className="mx-4 sm:mx-6 mt-4 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-6 sm:p-7 shadow">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Shopping</h1>
            <p className="mt-1 text-sm/relaxed text-white/80">
              Shared lists for your household. Items auto-save and sync.
            </p>
            <div className="mt-3 text-[11px] text-white/80">
              Household:&nbsp;<span className="font-mono">{householdId}</span>
            </div>
          </div>

          {/* List switcher & New List */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <select
                value={v2.activeListId}
                onChange={(e) => switchList(e.target.value)}
                className="rounded-xl bg-white/15 text-white px-3 py-1.5 text-xs outline-none hover:bg-white/25"
              >
                {activeLists.map((l) => (
                  <option key={l.id} value={l.id} className="text-gray-900">
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={() => createList(prompt('New list name?', 'Groceries') || 'Groceries')}
              className="rounded-xl bg-white/15 px-3 py-1.5 text-xs hover:bg-white/25"
            >
              + New List
            </button>
          </div>
        </div>

        {/* Rename / Manage current list */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {renameListId === activeList.id ? (
            <div className="flex items-center gap-1">
              <input
                autoFocus
                className="rounded-md bg-white/20 px-2 py-1 outline-none placeholder-white/60"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    renameList(activeList.id, newListName);
                    setRenameListId(null);
                  } else if (e.key === 'Escape') {
                    setRenameListId(null);
                  }
                }}
                placeholder={activeList.name}
              />
              <button
                onClick={() => {
                  renameList(activeList.id, newListName);
                  setRenameListId(null);
                }}
                className="rounded-md bg-white/20 px-2 py-1 hover:bg-white/30"
              >
                Save
              </button>
              <button
                onClick={() => setRenameListId(null)}
                className="rounded-md bg-white/10 px-2 py-1 hover:bg-white/20"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <button
                onClick={() => {
                  setRenameListId(activeList.id);
                  setNewListName(activeList.name);
                }}
                className="rounded-xl bg-white/15 px-3 py-1.5 hover:bg-white/25"
              >
                Rename
              </button>
              <button
                onClick={() => archiveList(activeList.id)}
                className="rounded-xl bg-white/15 px-3 py-1.5 hover:bg-white/25"
                title="Archive list"
              >
                Archive
              </button>
              <button
                onClick={() => setShowArchived((v) => !v)}
                className="rounded-xl bg-white/15 px-3 py-1.5 hover:bg-white/25"
                title="Show archived lists"
              >
                {showArchived ? 'Hide archived' : 'Show archived'}
              </button>
            </>
          )}
        </div>
      </section>

      <main className="mx-4 sm:mx-6 my-6 grid gap-6">
        {/* Add Bar */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-2 text-gray-900">{activeList.name}</h2>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder="Add item (e.g., 2x milk)"
              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
            />
            <button
              onClick={handleAdd}
              disabled={!input.trim()}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                !input.trim()
                  ? 'cursor-not-allowed bg-gray-200 text-gray-500'
                  : 'bg-fuchsia-600 text-white hover:bg-fuchsia-700 shadow-sm'
              }`}
            >
              Add
            </button>
          </div>

          {/* Toolbar */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <label className="text-xs text-gray-600">Sort</label>
              <select
                value={`${activeList.sort?.by || 'custom'}:${activeList.sort?.dir || 'asc'}`}
                onChange={(e) => {
                  const [by, dir] = e.target.value.split(':') as [SortBy, SortDir];
                  setSort(by, dir);
                }}
                className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
              >
                <option value="custom:asc">Custom</option>
                <option value="alpha:asc">A → Z</option>
                <option value="alpha:desc">Z → A</option>
                <option value="category:asc">Category ↑</option>
                <option value="category:desc">Category ↓</option>
                <option value="priority:desc">Priority ↑</option>
                <option value="priority:asc">Priority ↓</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
              />
            </div>

            <button
              onClick={clearBought}
              disabled={(activeList.items || []).every((i) => !i.isBought)}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50 disabled:opacity-50"
              title="Remove all bought items"
            >
              Clear bought
            </button>
            <button
              onClick={markAllUnbought}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50"
              title="Mark all as unbought"
            >
              Mark all unbought
            </button>
          </div>
        </section>

        {/* Active items */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <h3 className="text-base font-semibold mb-3 text-gray-900">Items</h3>

          {unbought.length === 0 ? (
            <div className="text-sm text-gray-500">
              No items yet. Try{' '}
              <button
                onClick={() => setInput('milk')}
                className="underline decoration-dotted text-fuchsia-700"
              >
                milk
              </button>
              ,{' '}
              <button
                onClick={() => setInput('eggs')}
                className="underline decoration-dotted text-fuchsia-700"
              >
                eggs
              </button>{' '}
              or{' '}
              <button
                onClick={() => setInput('bread')}
                className="underline decoration-dotted text-fuchsia-700"
              >
                bread
              </button>
              .
            </div>
          ) : (
            <ul className="space-y-2">
              {unbought.map((it) => (
                <ItemRow
                  key={it.id}
                  it={it}
                  onToggle={() => toggleBought(it.id)}
                  onRemove={() => removeItem(it.id)}
                  onMoveUp={() => moveItem(it.id, -1)}
                  onMoveDown={() => moveItem(it.id, 1)}
                  onChange={(patch) => updateItem(it.id, patch)}
                  canReorder={(activeList.sort?.by || 'custom') === 'custom'}
                  showContributor={showContributorLabels}
                  youId={userId}
                />
              ))}
            </ul>
          )}
        </section>

        {/* Bought items */}
        <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-gray-900">Bought</h3>
            <button
              onClick={() => setBoughtCollapsed(!boughtCollapsed)}
              className="text-xs rounded-lg border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50"
            >
              {boughtCollapsed ? 'Expand' : 'Collapse'}
            </button>
          </div>

          {!boughtCollapsed && (
            <>
              {bought.length === 0 ? (
                <div className="mt-3 text-sm text-gray-500">Nothing bought yet.</div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {bought.map((it) => (
                    <ItemRow
                      key={it.id}
                      it={it}
                      onToggle={() => toggleBought(it.id)}
                      onRemove={() => removeItem(it.id)}
                      onMoveUp={() => moveItem(it.id, -1)}
                      onMoveDown={() => moveItem(it.id, 1)}
                      onChange={(patch) => updateItem(it.id, patch)}
                      canReorder={(activeList.sort?.by || 'custom') === 'custom'}
                      showContributor={showContributorLabels}
                      youId={userId}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {/* Archived lists */}
        {showArchived && (
          <section className="rounded-3xl bg-white shadow-sm border border-black/5 p-4 sm:p-6">
            <h3 className="text-base font-semibold text-gray-900 mb-2">Archived lists</h3>
            {archivedLists.length === 0 ? (
              <div className="text-sm text-gray-500">No archived lists.</div>
            ) : (
              <ul className="space-y-2">
                {archivedLists.map((l) => (
                  <li
                    key={l.id}
                    className="flex items-center justify-between rounded-2xl border border-gray-200 bg-gray-50 p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm text-gray-900 truncate">{l.name}</div>
                      <div className="text-xs text-gray-600">{l.items.length} items</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => restoreList(l.id)}
                        className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs hover:bg-gray-50"
                      >
                        Restore
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      {/* Undo Toast */}
      {undoMsg && (
        <div className="fixed bottom-4 left-4 right-4 sm:right-auto z-50">
          <div className="mx-4 sm:mx-0 inline-flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow">
            <span>{undoMsg}</span>
            <button
              onClick={handleUndo}
              className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50"
            >
              Undo
            </button>
            <button
              onClick={() => setUndoMsg(null)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}

// -----------------------------
// Item Row Component
// -----------------------------
function ItemRow(props: {
  it: Item;
  onToggle: () => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onChange: (patch: Partial<Item>) => void;
  canReorder: boolean;
  showContributor: boolean;
  youId?: string;
}) {
  const { it, onToggle, onRemove, onMoveUp, onMoveDown, onChange, canReorder, showContributor, youId } = props;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(it.name);
  const [qty, setQty] = useState<number>(it.qty || 1);
  const [category, setCategory] = useState(it.category || '');
  const [notes, setNotes] = useState(it.notes || '');
  const [priority, setPriority] = useState<Priority>(it.priority ?? 0);

  useEffect(() => {
    setName(it.name);
    setQty(it.qty || 1);
    setCategory(it.category || '');
    setNotes(it.notes || '');
    setPriority((it.priority ?? 0) as Priority);
  }, [it.id]); // when switching items

  function save() {
    const patch: Partial<Item> = {
      name: name.trim() || it.name,
      qty: Math.max(1, Number(qty) || 1),
      category: category.trim() || undefined,
      notes: notes.trim() || undefined,
      priority,
    };
    onChange(patch);
    setEditing(false);
  }

  return (
    <li className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50 p-3">
      {/* Left: checkbox + title */}
      <div className="flex items-start gap-3 min-w-0">
        <input
          type="checkbox"
          checked={it.isBought}
          onChange={onToggle}
          className="mt-1 h-4 w-4 rounded border-gray-300"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`truncate ${it.isBought ? 'line-through text-gray-500' : 'text-gray-900'} text-sm`}>
              {it.name}
            </div>
            <span className="text-xs text-gray-600">×{it.qty}</span>
            {it.unit && <span className="text-xs text-gray-500">{it.unit}</span>}
            {priority !== 0 && (
              <span
                className={`ml-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] ${
                  priority > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-200 text-gray-700'
                }`}
                title={priority > 0 ? 'High priority' : 'Low priority'}
              >
                {priority > 0 ? 'High' : 'Low'}
              </span>
            )}
            {showContributor && (
              <span
                className="ml-1 inline-flex items-center rounded-full bg-white px-1.5 py-0.5 text-[10px] text-gray-700 border border-gray-300"
                title={`Added by ${it.addedBy === youId ? 'You' : it.addedByName}`}
                aria-label={`Added by ${it.addedBy === youId ? 'You' : it.addedByName}`}
              >
                {it.addedBy === youId ? 'You' : it.addedByName}
              </span>
            )}
          </div>

          {/* Meta line */}
          <div className="text-[11px] text-gray-500">
            {it.category && <span>#{it.category}</span>}
            {it.notes && <span className="ml-2">{it.notes}</span>}
          </div>
        </div>
      </div>

      {/* Right: actions */}
      <div className="flex items-center gap-2">
        {canReorder && (
          <>
            <button
              onClick={onMoveUp}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50"
              title="Move up"
            >
              ↑
            </button>
            <button
              onClick={onMoveDown}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50"
              title="Move down"
            >
              ↓
            </button>
          </>
        )}

        {!editing ? (
          <>
            <button
              onClick={() => setEditing(true)}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs hover:bg-gray-50"
            >
              Edit
            </button>
            <button
              onClick={onRemove}
              className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-700 hover:bg-red-100"
            >
              Remove
            </button>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              className="w-28 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
            />
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(parseInt(e.target.value || '1', 10))}
              className="w-16 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
            />
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="w-28 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes"
              className="w-40 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) as Priority)}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
              title="Priority"
            >
              <option value={0}>Normal</option>
              <option value={1}>High</option>
              <option value={-1}>Low</option>
            </select>
            <button
              onClick={save}
              className="rounded-lg bg-fuchsia-600 text-white px-3 py-1 text-xs hover:bg-fuchsia-700"
            >
              Save
            </button>
            <button
              onClick={() => setEditing(false)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-1 text-xs hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

// -----------------------------
// Migration & Initialization
// -----------------------------
function ensureV2(s: ShoppingV2 | ShoppingV1 | null | undefined): ShoppingV2 {
  if (!s) return createDefaultV2();

  // Already v2
  if ((s as any).version === 2) {
    const v2 = s as ShoppingV2;
    if (!v2.activeListId || !Array.isArray(v2.lists) || v2.lists.length === 0) {
      return createDefaultV2();
    }
    return v2;
  }

  // v1 → v2 migration
  if ((s as any).items) {
    const v1 = s as ShoppingV1;
    const id = newId();
    const ts = nowIso();
    const list: List = {
      id,
      name: 'Groceries',
      createdAt: ts,
      updatedAt: ts,
      items: Array.isArray(v1.items) ? v1.items : [],
      sort: { by: 'custom', dir: 'asc' },
      collapsed: { bought: true },
    };
    return { version: 2, activeListId: id, lists: [list] };
  }

  // Unknown shape → default
  return createDefaultV2();
}

function createDefaultV2(): ShoppingV2 {
  const id = newId();
  const ts = nowIso();
  return {
    version: 2,
    activeListId: id,
    lists: [
      {
        id,
        name: 'Groceries',
        createdAt: ts,
        updatedAt: ts,
        items: [],
        sort: { by: 'custom', dir: 'asc' },
        collapsed: { bought: true },
      },
    ],
  };
}
