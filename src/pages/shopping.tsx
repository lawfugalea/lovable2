import { useEffect, useState } from 'react';
import Head from 'next/head';
import Layout from '../components/Layout';
import { useSession } from 'next-auth/react';
import { useHouseholdId } from '@/lib/useHouseholdId';
import { usePageState } from '../hooks/usePageState';

interface ShoppingItem {
  id: number;
  name: string;
  purchased: boolean;
}

const STORAGE_KEY = 'houseflow_shopping_v1';
const PAGE_KEY = 'shopping';

export default function ShoppingPage() {
  const { status } = useSession();
  const { householdId, loading: hidLoading, error: hidError } = useHouseholdId();

  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [newItem, setNewItem] = useState('');

  // Wire to page-state (per household)
  const { state, setState, hydrated } = usePageState({
    householdId: householdId || '',
    page: PAGE_KEY,
    localKey: STORAGE_KEY,
    initial: { items: [] as ShoppingItem[] },
  });

  // Load from server/local once hydrated
  useEffect(() => {
    if (!hydrated) return;
    if (Array.isArray(state.items)) setItems(state.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Save whenever items change
  useEffect(() => {
    if (!hydrated) return;
    setState({ items } as any);
  }, [hydrated, items, setState]);

  const addItem = () => {
    const trimmed = newItem.trim();
    if (!trimmed) return;
    setItems(prev => [
      ...prev,
      { id: Date.now(), name: trimmed, purchased: false },
    ]);
    setNewItem('');
  };

  const togglePurchased = (id: number) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, purchased: !item.purchased } : item));
  };

  const removeItem = (id: number) => {
    setItems(prev => prev.filter(item => item.id !== id));
  };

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

  return (
    <Layout>
      <Head>
        <title>Shopping List – HouseFlow</title>
      </Head>

      <section className="mx-4 sm:mx-6 mt-4 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-500 text-white p-6 sm:p-7 shadow">
        <h1 className="text-xl sm:text-2xl font-semibold">Shared Shopping List</h1>
        <div className="mt-2 text-xs text-white/80">
          Household:&nbsp;<span className="font-mono">{householdId || '—'}</span>
        </div>
        {hidError && <div className="mt-2 text-xs text-amber-200">{hidError}</div>}
      </section>

      <main className="mx-4 sm:mx-6 my-6">
        <div className="mb-4 flex gap-2">
          <input
            type="text"
            value={newItem}
            onChange={e => setNewItem(e.target.value)}
            placeholder="Add an item…"
            className="flex-1 border border-gray-300 rounded px-3 py-2"
            onKeyDown={e => {
              if (e.key === 'Enter') addItem();
            }}
          />
          <button
            onClick={addItem}
            className="rounded-xl bg-fuchsia-600 text-white px-4 py-2 text-sm hover:bg-fuchsia-700"
          >
            Add
          </button>
        </div>

        {items.length === 0 ? (
          <p className="text-gray-500">No items yet. Start by adding something you need.</p>
        ) : (
          <ul className="space-y-2">
            {items.map(item => (
              <li key={item.id} className="flex items-center justify-between p-2 bg-white border rounded shadow-sm">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.purchased}
                    onChange={() => togglePurchased(item.id)}
                  />
                  <span className={item.purchased ? 'line-through text-gray-500' : ''}>{item.name}</span>
                </div>
                <button onClick={() => removeItem(item.id)} className="text-red-500 hover:underline">Remove</button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </Layout>
  );
}
