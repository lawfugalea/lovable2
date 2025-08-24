// src/pages/register.tsx
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/router';
import Image from 'next/image';
import Head from 'next/head';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOk(false);
    setLoading(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErr(data?.error ?? 'Failed to register');
        return;
      }
      setOk(true);
      setTimeout(() => router.push('/'), 800);
    } catch (e: any) {
      setErr(e?.message || 'Failed to register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head><title>Create account – HouseFlow</title></Head>

      <main className="min-h-screen bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          {/* Combined card with glass logo header (same width as form) */}
          <div className="overflow-hidden rounded-3xl shadow-xl">
            {/* Glass logo header */}
            <div className="bg-white/10 backdrop-blur-md border-b border-white/20 flex justify-center py-6">
              <Image
                src="/logo.png"
                alt="HouseFlow"
                width={80}
                height={80}
                className="rounded-2xl"
                priority
              />
            </div>

            {/* White form card */}
            <div className="bg-white px-6 py-6">
              <h1 className="text-2xl font-bold text-center text-gray-800 mb-1">Create your account</h1>
              <p className="text-center text-sm text-gray-500 mb-6">Join HouseFlow and start your household</p>

              <form onSubmit={onSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-700 mb-1">Name</label>
                  <input
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-700 mb-1">Password</label>
                  <input
                    type="password"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>

                {err && <p className="text-sm text-red-600 -mt-1">{err}</p>}
                {ok && <p className="text-sm text-emerald-700 -mt-1">Account created. Redirecting…</p>}

                <button
                  disabled={loading}
                  className={`w-full rounded-xl py-2.5 font-medium text-white shadow-sm transition
                    ${loading ? 'bg-gray-400' : 'bg-fuchsia-600 hover:bg-fuchsia-700'}`}
                >
                  {loading ? 'Creating…' : 'Create account'}
                </button>
              </form>

              <p className="text-sm text-center mt-4 text-gray-700">
                Already have an account?{' '}
                <a className="underline text-fuchsia-700 hover:text-fuchsia-800" href="/">
                  Sign in
                </a>
              </p>
            </div>
          </div>

          {/* Footer subtle note */}
          <div className="text-center text-xs text-white/80 mt-4">
            By creating an account you agree to the household rules.
          </div>
        </div>
      </main>
    </>
  );
}
