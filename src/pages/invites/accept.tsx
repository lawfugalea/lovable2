// src/pages/api/invites/accept.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import type { InviteStatus, MemberRole } from '@prisma/client';

async function resolveUserId(req: NextApiRequest, res: NextApiResponse): Promise<string | null> {
  const sess = (await getServerSession(req, res, authOptions as any)) as any;
  const sid = sess?.user?.id as string | undefined;
  const semail = (sess?.user?.email as string | undefined)?.toLowerCase();
  if (!sid && !semail) { res.status(401).json({ error: 'Sign in required' }); return null; }
  if (sid) { const u = await prisma.user.findUnique({ where: { id: sid }, select: { id: true } }); if (u) return u.id; }
  if (semail) { const u = await prisma.user.findUnique({ where: { email: semail }, select: { id: true } }); if (u) return u.id; }
  res.status(401).json({ error: 'User for session not found. Please sign out and sign in again.' });
  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', ['GET']); return res.status(405).end('Method Not Allowed'); }

  const { token } = req.query as { token?: string };
  if (!token) return res.status(400).json({ error: 'Missing token' });

  const userId = await resolveUserId(req, res);
  if (!userId) return;

  const invite = await prisma.invite.findFirst({
    where: { token },
    select: { id: true, householdId: true, role: true, status: true, expiresAt: true },
  });
  if (!invite) return res.status(404).json({ error: 'Invite not found' });
  if (invite.status !== 'PENDING') return res.status(400).json({ error: 'Invite is not pending' });
  if (invite.expiresAt.getTime() < Date.now()) return res.status(400).json({ error: 'Invite has expired' });

  const existing = await prisma.membership.findFirst({
    where: { userId, householdId: invite.householdId },
    select: { id: true },
  });
  if (!existing) {
    await prisma.membership.create({
      data: { userId, householdId: invite.householdId, role: 'MEMBER' as MemberRole },
    });
  }

  await prisma.invite.update({
    where: { id: invite.id },
    data: { status: 'ACCEPTED' as InviteStatus, acceptedById: userId, acceptedAt: new Date() },
  });

  return res.status(200).json({ ok: true, householdId: invite.householdId });
}
