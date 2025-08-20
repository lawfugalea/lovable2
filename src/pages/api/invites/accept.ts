// src/pages/api/invites/accept.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import type { InviteStatus, MemberRole } from '@prisma/client';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end('Method Not Allowed');
  }

  const token = (req.query.token as string | undefined)?.trim();
  if (!token) return res.status(400).json({ error: 'Missing token' });

  const session = (await getServerSession(req, res, authOptions as any)) as any;
  const sid = session?.user?.id as string | undefined;
  const semail = (session?.user?.email as string | undefined)?.toLowerCase();
  if (!sid && !semail) return res.status(401).json({ error: 'Sign in required' });

  // Resolve real DB user id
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
    return res
      .status(401)
      .json({ error: 'User for session not found. Please sign out and sign in again.' });
  }

  const invite = await prisma.invite.findFirst({
    where: { token },
    select: { id: true, householdId: true, role: true, status: true, expiresAt: true },
  });
  if (!invite) return res.status(404).json({ error: 'Invite not found' });
  if (invite.status !== ('PENDING' as InviteStatus)) {
    return res.status(400).json({ error: 'Invite is not pending' });
  }
  if (invite.expiresAt.getTime() < Date.now()) {
    return res.status(400).json({ error: 'Invite has expired' });
  }

  const existing = await prisma.membership.findFirst({
    where: { userId, householdId: invite.householdId },
    select: { id: true },
  });
  if (!existing) {
    await prisma.membership.create({
      data: { userId, householdId: invite.householdId, role: ('MEMBER' as MemberRole) },
    });
  }

  await prisma.invite.update({
    where: { id: invite.id },
    data: { status: ('ACCEPTED' as InviteStatus), acceptedById: userId, acceptedAt: new Date() },
  });

  return res.status(200).json({ ok: true, householdId: invite.householdId });
}
