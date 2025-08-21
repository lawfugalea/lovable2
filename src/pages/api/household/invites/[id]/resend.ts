// src/pages/api/household/invites/[id]/resend.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import { sendInviteEmail } from '@/lib/mailer';

async function resolveUserId(req: NextApiRequest, res: NextApiResponse): Promise<string | null> {
  const sess = (await getServerSession(req, res, authOptions as any)) as any;
  const sid = sess?.user?.id as string | undefined;
  const semail = (sess?.user?.email as string | undefined)?.toLowerCase();

  if (sid) {
    const u = await prisma.user.findUnique({ where: { id: sid }, select: { id: true } });
    if (u) return u.id;
  }
  if (semail) {
    const u = await prisma.user.findUnique({ where: { email: semail }, select: { id: true } });
    if (u) return u.id;
  }

  res.status(401).json({ error: 'Unauthorized' });
  return null;
}

function makeAcceptUrl(req: NextApiRequest, token: string) {
  const base = (process.env.INVITES_BASE_URL || '').replace(/\/$/, '');
  if (base) return `${base}/invites/accept?token=${encodeURIComponent(token)}`;
  const proto = (req.headers['x-forwarded-proto'] as string) || 'http';
  const host = (req.headers['host'] as string) || 'localhost:3000';
  return `${proto}://${host}/invites/accept?token=${encodeURIComponent(token)}`;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end('Method Not Allowed');
  }

  const id = req.query.id as string;
  const invite = await prisma.invite.findUnique({
    where: { id },
    select: { id: true, householdId: true, email: true, token: true },
  });
  if (!invite) return res.status(404).json({ error: 'Invite not found' });
  if (!invite.email) return res.status(400).json({ error: 'Cannot resend: link-only invite' });

  const userId = await resolveUserId(req, res);
  if (!userId) return;

  // Only owners may resend
  const membership = await prisma.membership.findFirst({
    where: { userId, householdId: invite.householdId },
    select: { role: true },
  });
  if (!membership || membership.role !== 'OWNER') {
    return res.status(403).json({ error: 'Forbidden: owner role required' });
  }

  const inviter = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });
  const household = await prisma.household.findUnique({
    where: { id: invite.householdId },
    select: { name: true },
  });

  const acceptUrl = makeAcceptUrl(req, invite.token);

  const r = await sendInviteEmail({
    to: invite.email,
    acceptUrl,
    inviterName: inviter?.name || inviter?.email || 'A Houseflow user',
    householdName: household?.name || 'your household',
  });

  if (!r.ok) return res.status(500).json({ ok: false, error: r.error, from: r.fromUsed, to: r.to });
  return res.status(200).json({ ok: true, from: r.fromUsed, to: r.to, id: r.providerId });
}
