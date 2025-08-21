import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', ['POST']); return res.status(405).end('Method Not Allowed'); }

  const sess = (await getServerSession(req, res, authOptions as any)) as any;
  const actingUserId = sess?.user?.id as string | undefined;
  if (!actingUserId) return res.status(401).json({ error: 'Unauthorized' });

  const membershipId = req.query.id as string;
  if (!membershipId) return res.status(400).json({ error: 'Missing membership id' });

  // Who are we removing?
  const target = await prisma.membership.findUnique({
    where: { id: membershipId },
    select: { id: true, userId: true, role: true, householdId: true },
  });
  if (!target) return res.status(404).json({ error: 'Membership not found' });

  // Acting user must be OWNER in that household
  const acting = await prisma.membership.findFirst({
    where: { userId: actingUserId, householdId: target.householdId },
    select: { role: true },
  });
  if (!acting || acting.role !== 'OWNER') return res.status(403).json({ error: 'Forbidden: owner role required' });

  // Safety rails
  if (target.role === 'OWNER') return res.status(400).json({ error: 'Cannot remove the household owner' });
  if (target.userId === actingUserId) return res.status(400).json({ error: 'Owners cannot remove themselves' });

  await prisma.membership.delete({ where: { id: target.id } });
  return res.status(200).json({ ok: true });
}
