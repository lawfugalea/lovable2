import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import type { InviteStatus, MemberRole } from '@prisma/client';

type Props =
  | { ok: true; householdId: string }
  | { ok: false; message: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const { req, res, query } = ctx;
  const token = (query.token as string | undefined)?.trim() || '';

  if (!token) {
    return { props: { ok: false, message: 'Missing invite token.' } };
  }

  // Require sign-in (NextAuth pages.signIn is '/')
  const session = (await getServerSession(req as any, res as any, authOptions as any)) as any;
  const sid = session?.user?.id as string | undefined;
  const semail = (session?.user?.email as string | undefined)?.toLowerCase();
  if (!sid && !semail) {
    // Keep token in URL so after login user can retry
    return {
      redirect: {
        destination: `/?signin=1&next=${encodeURIComponent(`/invites/accept?token=${token}`)}`,
        permanent: false,
      },
    };
  }

  // Resolve the actual DB user id (handle stale sessions gracefully)
  let userId: string | null = null;
  if (sid) {
    const u = await prisma.user.findUnique({ where: { id: sid }, select: { id: true } });
    if (u) userId = u.id;
  }
  if (!userId && semail) {
    const u = await prisma.user.findUnique({ where: { email: semail }, select: { id: true } });
    if (u) userId = u.id;
  }
  if (!userId) {
    return { props: { ok: false, message: 'User for session not found. Please sign out and sign in again.' } };
  }

  // Lookup invite
  const invite = await prisma.invite.findFirst({
    where: { token },
    select: { id: true, householdId: true, role: true, status: true, expiresAt: true },
  });
  if (!invite) return { props: { ok: false, message: 'Invite not found.' } };
  if (invite.status !== ('PENDING' as InviteStatus)) {
    return { props: { ok: false, message: 'Invite is not pending.' } };
  }
  if (invite.expiresAt.getTime() < Date.now()) {
    return { props: { ok: false, message: 'Invite has expired.' } };
  }

  // Ensure membership
  const existing = await prisma.membership.findFirst({
    where: { userId, householdId: invite.householdId },
    select: { id: true },
  });
  if (!existing) {
    await prisma.membership.create({
      data: { userId, householdId: invite.householdId, role: ('MEMBER' as MemberRole) },
    });
  }

  // Mark invite accepted
  await prisma.invite.update({
    where: { id: invite.id },
    data: {
      status: ('ACCEPTED' as InviteStatus),
      acceptedById: userId,
      acceptedAt: new Date(),
    },
  });

  // Redirect to settings for this household (keeps your UI flow)
  return {
    redirect: {
      destination: `/settings?hid=${encodeURIComponent(invite.householdId)}&accepted=1`,
      permanent: false,
    },
  };
};

export default function AcceptInvitePage(props: Props) {
  // This only renders for error cases or if we didn’t redirect above.
  return (
    <>
      <Head><title>Invite – Houseflow</title></Head>
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-black/5 bg-white shadow p-6">
          {props.ok ? (
            <div>
              <h1 className="text-lg font-semibold mb-2">Invite accepted</h1>
              <p className="text-sm text-gray-600">
                You’ve joined the household. Continue to{' '}
                <Link href={`/settings?hid=${encodeURIComponent(props.householdId)}`} className="text-fuchsia-600 underline">
                  Settings
                </Link>.
              </p>
            </div>
          ) : (
            <div>
              <h1 className="text-lg font-semibold mb-2">Invite problem</h1>
              <p className="text-sm text-red-600 mb-3">{props.message}</p>
              <Link href="/settings" className="text-sm text-fuchsia-600 underline">
                Go to Settings
              </Link>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
