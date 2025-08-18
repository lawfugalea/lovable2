import { useState } from 'react';
import Head from 'next/head';
import Layout from '../components/Layout';

interface Member {
  id: number;
  email: string;
  role: 'owner' | 'earner' | 'viewer';
}

export default function SettingsPage() {
  const [members, setMembers] = useState<Member[]>([
    { id: 1, email: 'you@example.com', role: 'owner' },
  ]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'earner' | 'viewer'>('earner');

  const inviteMember = () => {
    const trimmed = email.trim();
    if (!trimmed) return;
    setMembers(prev => [
      ...prev,
      { id: Date.now(), email: trimmed, role },
    ]);
    setEmail('');
  };

  const removeMember = (id: number) => {
    setMembers(prev => prev.filter(m => m.id !== id));
  };

  return (
    <Layout>
      <Head>
        <title>Manage Household – HouseFlow</title>
      </Head>
      <h2 className="text-2xl font-semibold mb-4">Household Management</h2>
      <section className="mb-6">
        <h3 className="font-semibold mb-2">Invite a Member</h3>
        <div className="flex gap-2 items-end">
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email address"
            className="flex-1 border border-gray-300 rounded px-3 py-2"
          />
          <select
            value={role}
            onChange={e => setRole(e.target.value as any)}
            className="border border-gray-300 rounded px-3 py-2"
          >
            <option value="earner">Earner</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            onClick={inviteMember}
            className="bg-primary text-white px-4 py-2 rounded hover:bg-primary-dark"
          >Invite</button>
        </div>
      </section>
      <section>
        <h3 className="font-semibold mb-2">Current Members</h3>
        <ul className="space-y-2">
          {members.map(member => (
            <li key={member.id} className="flex items-center justify-between p-2 bg-white border rounded shadow-sm">
              <div>
                <p className="font-medium">{member.email}</p>
                <p className="text-sm text-gray-500 capitalize">{member.role}</p>
              </div>
              {member.role !== 'owner' && (
                <button onClick={() => removeMember(member.id)} className="text-red-500 hover:underline">
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Layout>
  );
}