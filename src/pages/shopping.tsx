// /src/pages/shopping.tsx
import Head from 'next/head';
import Layout from '@/components/Layout';
import { useEffect, useState } from 'react';

type Item = { id: string; name: string; qty: number; checked: boolean; householdId: string };

export default function ShoppingPage() {
  const [householdId, setHouseholdId] = useState<string>('');
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/shopping', { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `Fetch failed (${res.status})`);
      }
      const j = await res.json();
      setHouseholdId(j.householdId || '');
      setItems(j?.data?.items || []);
    } catch (e: any) {
      setError(e?.message || 'Failed to load shopping items');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const add = async () => {
    if (!name.trim()) return;
    setError(null);
    try {
      const res = await fetch('/api/shopping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), qty }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `Add failed (${res.status})`);
      }
      setName('');
      setQty(1);
      load();
    } catch (e: any) {
      setError(e?.message || 'Failed to add item');
    }
  };

  const toggle = async (id: string, checked: boolean) => {
    setError(null);
    try {
      const res = await fetch('/api/shopping', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, checked }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `Update failed (${res.status})`);
      }
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, checked } : it)));
    } catch (e: any) {
      setError(e?.message || 'Failed to update item');
    }
  };

  const remove = async (id: string) => {
    setError(null);
    try {
      const res = await fetch('/api/shopping', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `Delete failed (${res.status})`);
      }
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch (e: any) {
      setError(e?.message || 'Failed to delete item');
    }
  };

  return (
    <Layout>
      <Head>
        <title>Shopping</title>
      </Head>

      <div className="mx-auto max-w-3xl px-4 py-6">
        <h1 className="text-2xl font-semibold">Shopping</h1>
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
            <div className="mt-6 grid grid-cols-12 gap-3">
              <input
                className="col-span-7 rounded-md border px-3 py-2"
                placeholder="Add item"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                className="col-span-3 rounded-md border px-3 py-2"
                placeholder="Qty"
                type="number"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value || 1))}
              />
              <button
                onClick={add}
                className="col-span-2 rounded-md bg-black px-3 py-2 text-white hover:opacity-90"
              >
                Add
              </button>
            </div>

            <div className="mt-6 space-y-2">
              {items.map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-lg border p-3">
                  <label className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={it.checked}
                      onChange={(e) => toggle(it.id, e.target.checked)}
                    />
                    <span className={`text-sm ${it.checked ? 'line-through text-gray-400' : ''}`}>
                      {it.name} <span className="text-gray-400">×{it.qty}</span>
                    </span>
                  </label>
                  <button
                    onClick={() => remove(it.id)}
                    className="rounded-md border px-3 py-2 hover:bg-gray-50 text-sm"
                  >
                    Remove
                  </button>
                </div>
              ))}
              {items.length === 0 && <div className="text-sm text-gray-500">No items yet</div>}
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
