import type { NextApiRequest, NextApiResponse } from 'next';
import { getToken } from 'next-auth/jwt';
import { prisma } from '@/lib/prisma';
import { ensureMember } from '@/lib/auth-helpers';

const SECRET = process.env.NEXTAUTH_SECRET!;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const token = await getToken({ req, secret: SECRET });
  if (!token || !token.sub) return res.status(401).send('Unauthorized');

  const { method } = req;

  if (method === 'GET') {
    const { householdId, page } = req.query as { householdId?: string; page?: string };
    if (!householdId || !page) return res.status(400).send('householdId and page are required');

    // ✅ Only members can read this household’s state
    await ensureMember(token.sub as string, householdId);

    const row = await prisma.pageState.findUnique({
      where: { householdId_page: { householdId, page } },
    });
    if (!row) return res.status(404).send('Not found');
    return res.status(200).json({ id: row.id, data: row.data, updatedAt: row.updatedAt, updatedBy: row.updatedBy });
  }

  if (method === 'PUT') {
    const { householdId, page, data } = req.body || {};
    if (!householdId || !page) return res.status(400).send('householdId and page are required');

    // ✅ Only members can write this household’s state
    await ensureMember(token.sub as string, householdId);

    const updatedBy = (token.sub as string) || (token.email as string) || undefined;
    const row = await prisma.pageState.upsert({
      where: { householdId_page: { householdId, page } },
      update: { data, updatedBy },
      create: { householdId, page, data, updatedBy },
      select: { id: true, updatedAt: true, updatedBy: true },
    });
    return res.status(200).json(row);
  }

  res.setHeader('Allow', 'GET, PUT');
  return res.status(405).send('Method Not Allowed');
}
