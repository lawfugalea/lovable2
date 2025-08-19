// src/pages/invite/accept.tsx
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useSession, signIn } from 'next-auth/react';

export default function AcceptInvitePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { token } = router.query;
  const [msg, setMsg] = useState('Validating invite…');

  useEffect(() => {
    if (!token) return;
    if (status === 'unauthenticated') {
      // redirect to login then back
      signIn(undefined, { callbackUrl: `/invite/accept?token=${encodeURIComponent(String(token))}` });
      return;
    }
    if (status === 'authenticated') {
      (async () => {
        try {
          const r = await fetch('/api/invites/accept', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
          });
          if (!r.ok) throw new Error(await r.text());
          const json = await r.json();
          setMsg('Success! Redirecting…');
          router.replace(`/finances?hid=${json.householdId}`);
        } catch (e: any) {
          setMsg(e?.message || 'Invite invalid.');
        }
      })();
    }
  }, [token, status, router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="rounded-xl border border-gray-800/40 bg-gray-900/30 px-6 py-4 text-sm text-gray-200">
        {msg}
      </div>
    </div>
  );
}
