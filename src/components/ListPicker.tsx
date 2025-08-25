// /src/components/ListPicker.tsx
import { useState } from 'react';
import useSWR from 'swr';

const fetcher = (u: string) => fetch(u, { credentials: 'include' }).then(r => r.json());

type Props = {
  selectedId: string | null;
  onChange: (id: string) => void;
};

export default function ListPicker({ selectedId, onChange }: Props) {
  const { data, mutate, isLoading } = useSWR('/api/shopping/lists', fetcher, {
    refreshInterval: 10000, revalidateOnFocus: true, keepPreviousData: true,
  });
  const [newName, setNewName] = useState('');
  const lists = (data?.lists ?? []) as Array<any>;
  const activeLists = lists.filter((l) => !l.archivedAt);
  const archivedLists = lists.filter((l) => l.archivedAt);

  async function createList() {
    const name = newName.trim();
    if (!name) return;
    await fetch('/api/shopping/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name }),
    });
    setNewName('');
    mutate();
  }

  async function renameList(id: string, name: string) {
    await fetch(`/api/shopping/lists/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name }),
    });
    mutate();
  }

  async function setArchive(id: string, archive: boolean) {
    await fetch(`/api/shopping/lists/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(archive ? { archive: true } : { unarchive: true }),
    });
    mutate();
  }

  async function deleteList(id: string) {
    if (!confirm('Delete this list? This cannot be undone.')) return;
    await fetch(`/api/shopping/lists/${id}?force=true`, { method: 'DELETE', credentials: 'include' });
    if (selectedId === id) onChange('');
    mutate();
  }

  return (
    <div className="rounded-3xl p-4 bg-white/5 backdrop-blur shadow-sm">
      <div className="mb-3 flex gap-2 items-center">
        <select
          className="rounded-xl px-3 py-2 bg-white/10"
          disabled={isLoading || lists.length === 0}
          value={selectedId ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <optgroup label="Active">
            {activeLists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </optgroup>
          {archivedLists.length > 0 && (
            <optgroup label="Archived">
              {archivedLists.map(l => <option key={l.id} value={l.id}>{l.name} (archived)</option>)}
            </optgroup>
          )}
        </select>

        {selectedId && (
          <div className="flex gap-2">
            <button
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20"
              onClick={async () => {
                const current = lists.find((l: any) => l.id === selectedId);
                const name = prompt('Rename list', current?.name ?? '');
                if (name && name.trim()) await renameList(selectedId, name.trim());
              }}
            >
              Rename
            </button>
            <button
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20"
              onClick={() => {
                const current = lists.find((l: any) => l.id === selectedId);
                setArchive(selectedId, !current?.archivedAt);
              }}
            >
              {lists.find((l: any) => l.id === selectedId)?.archivedAt ? 'Unarchive' : 'Archive'}
            </button>
            <button
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20"
              onClick={() => deleteList(selectedId)}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 rounded-xl px-3 py-2 bg-white/10"
          placeholder="New list name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && createList()}
        />
        <button className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20" onClick={createList}>
          Add
        </button>
      </div>
    </div>
  );
}
