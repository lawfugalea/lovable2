// src/pages/invites/accept.tsx
import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const token = (ctx.query.token as string | undefined)?.trim() || '';
  if (token) {
    return {
      redirect: {
        destination: `/api/invites/accept?token=${encodeURIComponent(token)}`,
        permanent: false,
      },
    };
  }
  return { props: {} };
};

export default function AcceptInvitePage() {
  return (
    <>
      <Head><title>Invite – Houseflow</title></Head>
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-black/5 bg-white shadow p-6">
          <h1 className="text-lg font-semibold mb-2">Invite</h1>
          <p className="text-sm text-gray-600 mb-3">
            This link is missing a token. Please use the invite link from your email.
          </p>
          <Link href="/settings" className="text-sm text-fuchsia-600 underline">
            Go to Settings
          </Link>
        </div>
      </main>
    </>
  );
}
