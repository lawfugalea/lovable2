import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';

async function requireUser(req: NextApiRequest, res: NextApiResponse) {
  const sess = (await getServerSession(req, res, authOptions as any)) as any;
  const userId = sess?.user?.id as string | undefined;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  return userId;
}

async function assertMember(userId: string, householdId: string) {
  const m = await prisma.membership.findFirst({
    where: { userId, householdId },
    select: { id: true },
  });
  return !!m;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const userId = await requireUser(req, res);
  if (!userId) return;

  if (req.method === 'POST') {
    const { householdId, ensureDefault } = (req.body || {}) as {
      householdId?: string;
      ensureDefault?: boolean;
    };
    if (!householdId) return res.status(400).json({ error: 'Missing householdId' });

    const ok = await assertMember(userId, householdId);
    if (!ok) return res.status(403).json({ error: 'Forbidden: not a member' });

    let list = await prisma.shoppingList.findFirst({
      where: { householdId, name: 'Main' },
    });

    if (!list && ensureDefault) {
      list = await prisma.shoppingList.create({
        data: { householdId, name: 'Main' },
      });
    }

    if (!list) return res.status(404).json({ error: 'No list found' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ list });
  }

  res.setHeader('Allow', ['POST']);
  return res.status(405).end('Method Not Allowed');
}
