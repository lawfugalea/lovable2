import type { NextApiRequest, NextApiResponse } from 'next';
import { getToken } from 'next-auth/jwt';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

const secret = process.env.NEXTAUTH_SECRET!;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const token = await getToken({ req, secret });
  if (!token?.id) return res.status(401).json({ ok: false, error: 'Unauthorized' });

  const { householdId, page } =
    (req.method === 'GET' ? req.query : req.body) as { householdId?: string; page?: string };

  const _householdId = (householdId ?? '').toString();
  const _page = (page ?? '').toString();

  if (!_householdId || !_page) return res.status(400).json({ ok: false, error: 'householdId and page are required' });

  try {
    if (req.method === 'GET') {
      const row = await prisma.pageState.findUnique({
        where: { householdId_page: { householdId: _householdId, page: _page } },
      });
      return res.status(200).json({ ok: true, data: row?.data ?? null, updatedAt: row?.updatedAt ?? null });
    }

    if (req.method === 'PUT') {
      // ensure the body data is a valid JSON value for Prisma
      const incoming = (req.body?.data ?? null) as unknown;
      const data = incoming as Prisma.InputJsonValue;

      const saved = await prisma.pageState.upsert({
        where: { householdId_page: { householdId: _householdId, page: _page } },
        create: {
          householdId: _householdId,
          page: _page,
          data,
          updatedBy: token.id as string,
        },
        update: {
          data,
          updatedBy: token.id as string,
        },
      });
      return res.status(200).json({ ok: true, data: saved.data, updatedAt: saved.updatedAt });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch {
    return res.status(500).json({ ok: false, error: 'Server error' });
  }
}
