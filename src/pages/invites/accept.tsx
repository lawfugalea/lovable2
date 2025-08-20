// src/pages/invites/accept.tsx
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';

export default function AcceptInvitePage() {
  const router = useRouter();
  const { token } = router.query;

  // Client-side redirect so this page can be statically exported
  useEffect(() => {
    if (typeof token === 'string' && token.trim()) {
      const url = `/api/invites/accept?token=${encodeURIComponent(token)}`;
      // Use replace() so the invite page doesn't stick in history
      window.location.replace(url);
    }
  }, [token]);

  return (
    <>
      <Head><title>Invite – Houseflow</title></Head>

      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-black/5 bg-white shadow p-6">
          {typeof token === 'string' && token.trim() ? (
            <>
              <h1 className="text-lg font-semibold mb-2">Accepting your invite…</h1>
              <p className="text-sm text-gray-600">
                Redirecting to complete the invite. If nothing happens,&nbsp;
                <a
                  href={`/api/invites/accept?token=${encodeURIComponent(String(token))}`}
                  className="text-fuchsia-600 underline"
                >
                  click here
                </a>.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-lg font-semibold mb-2">Invite</h1>
              <p className="text-sm text-gray-600 mb-3">
                This link is missing a token. Please use the invite link from your email.
              </p>
              <Link href="/settings" className="text-sm text-fuchsia-600 underline">
                Go to Settings
              </Link>
            </>
          )}
        </div>
      </main>
    </>
  );
}
