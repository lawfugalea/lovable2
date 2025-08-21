// src/pages/invites/accept.tsx
// SSR page that consumes the invite token and redirects to /settings.
// IMPORTANT: do not link or redirect to /api/invites/accept anywhere.

import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';

type Props = { error?: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const token = (ctx.query.token as string | undefined)?.trim() || '';
  if (!token) {
    return { props: { error: 'Missing token' } };
  }

  const invite = await prisma.invite.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      role: true,
      expiresAt: true,
      householdId: true,
    },
  });

  if (!invite) {
    return { props: { error: 'Invite not found' } };
  }
  if (invite.status !== 'PENDING') {
    return { props: { error: 'Invite already used or not pending' } };
  }
  if (invite.expiresAt <= new Date()) {
    return { props: { error: 'Invite expired' } };
  }

  // Cast so TS knows .user exists on session
  const session = (await getServerSession(ctx.req, ctx.res, authOptions as any)) as any;
  const userId = session?.user?.id as string | undefined;

  if (!userId) {
    const next = `/invites/accept?token=${encodeURIComponent(token)}`;
    return {
      redirect: {
        destination: `/?signin=1&next=${encodeURIComponent(next)}`,
        permanent: false,
      },
    };
  }

  // Upsert membership (idempotent)
  const existing = await prisma.membership.findFirst({
    where: { userId, householdId: invite.householdId },
    select: { id: true },
  });

  if (!existing) {
    await prisma.membership.create({
      data: {
        userId,
        householdId: invite.householdId,
        role: invite.role, // 'OWNER' | 'MEMBER'
      },
    });
  }

  // Mark invite accepted (idempotent)
  await prisma.invite.update({
    where: { id: invite.id },
    data: {
      status: 'ACCEPTED',
      acceptedAt: new Date(),
      acceptedById: userId,
    },
  });

  // Final redirect to settings
  return {
    redirect: {
      destination: `/settings?hid=${encodeURIComponent(invite.householdId)}&joined=1`,
      permanent: false,
    },
  };
};

export default function AcceptInvitePage({ error }: Props) {
  // Only renders on error cases
  return (
    <>
      <Head>
        <title>Invite – Houseflow</title>
      </Head>
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-black/5 bg-white shadow p-6">
          <h1 className="text-lg font-semibold mb-2">Invite</h1>
          {error ? (
            <>
              <p className="text-sm text-gray-700 mb-3">{error}</p>
              <Link href="/settings" className="text-sm text-fuchsia-600 underline">
                Go to Settings
              </Link>
            </>
          ) : (
            <p className="text-sm text-gray-600">Completing…</p>
          )}
        </div>
      </main>
    </>
  );
}
