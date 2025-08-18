import { useState } from 'react';
import Head from 'next/head';
import Layout from '../components/Layout';

interface ShoppingItem {
  id: number;
  name: string;
  purchased: boolean;
}

export default function ShoppingPage() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [newItem, setNewItem] = useState('');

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

  return (
    <Layout>
      <Head>
        <title>Shopping List – HouseFlow</title>
      </Head>
      <h2 className="text-2xl font-semibold mb-4">Shared Shopping List</h2>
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
          className="bg-primary text-white px-4 py-2 rounded hover:bg-primary-dark"
        >Add</button>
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
    </Layout>
  );
}