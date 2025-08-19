import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth-helpers';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).send('Method Not Allowed');
    }
    const { user } = await requireUser(req);

    // If user already owns or is member of at least one household, return first
    const member = await prisma.membership.findFirst({ where: { userId: user.id } });
    if (member) return res.status(200).json({ householdId: member.householdId });

    const hh = await prisma.household.create({
      data: {
        name: `${user.name || 'Household'}`,
        ownerId: user.id,
        members: {
          create: { userId: user.id, role: 'OWNER' },
        },
      },
    });
    return res.status(201).json({ householdId: hh.id });
  } catch (e: any) {
    return res.status(e?.status || 500).send(e?.message || 'Server error');
  }
}
