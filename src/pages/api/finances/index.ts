// /src/pages/api/finances/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { withHouseholdGuard } from '@/lib/household-guard';

type Ok = { ok: true; householdId: string; data?: any };
type Err = { error: string };

const PAGE_KEY = 'finances';

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  try {
    await withHouseholdGuard(req, res, async ({ householdId }) => {
      switch (req.method) {
        case 'GET': {
          // Get or create the PageState row for this household/page
          let state = await prisma.pageState.findUnique({
            where: { householdId_page: { householdId, page: PAGE_KEY } },
          });

          if (!state) {
            // Initialize empty data structure compatible with your UI
            state = await prisma.pageState.create({
              data: {
                householdId,
                page: PAGE_KEY,
                data: {
                  accounts: [],
                  earners: [],
                  settings: { personalKeepsPerUser: 0, monthlyTargets: {} },
                },
              },
            });
          }

          return res.status(200).json({
            ok: true,
            householdId,
            data: state.data ?? {},
          });
        }

        case 'PUT': {
          // Whatever the UI sends becomes the stored JSON (validated server-side if desired)
          const payload = req.body ?? {};
          await prisma.pageState.upsert({
            where: { householdId_page: { householdId, page: PAGE_KEY } },
            create: {
              householdId,
              page: PAGE_KEY,
              data: payload,
            },
            update: {
              data: payload,
            },
          });

          return res.status(200).json({ ok: true, householdId });
        }

        default: {
          res.setHeader('Allow', 'GET,PUT');
          return res.status(405).json({ error: 'Method Not Allowed' });
        }
      }
    });
  } catch (e: any) {
    const msg = (e?.message || '').toLowerCase();
    const code = msg.includes('forbidden') ? 403 : msg.includes('unauthorized') ? 401 : 500;
    return res.status(code).json({ error: code === 500 ? 'Internal Server Error' : e.message });
  }
}
