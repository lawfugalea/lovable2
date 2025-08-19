// /src/pages/api/shopping/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { withHouseholdGuard } from '@/lib/household-guard';

type Ok = { ok: true; householdId: string; data?: any };
type Err = { error: string };

const PAGE_KEY = 'shopping';

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  try {
    await withHouseholdGuard(req, res, async ({ householdId }) => {
      // Fetch current state (or initialize)
      let state = await prisma.pageState.findUnique({
        where: { householdId_page: { householdId, page: PAGE_KEY } },
      });

      if (!state) {
        state = await prisma.pageState.create({
          data: {
            householdId,
            page: PAGE_KEY,
            data: { items: [] },
          },
        });
      }

      const current = (state.data ?? {}) as { items?: any[] };
      const items = Array.isArray(current.items) ? current.items : [];

      switch (req.method) {
        case 'GET': {
          return res.status(200).json({ ok: true, householdId, data: { items } });
        }

        case 'POST': {
          const { name, qty = 1 } = req.body || {};
          if (!name || typeof name !== 'string') {
            return res.status(400).json({ error: 'Invalid name' });
          }
          const newItem = {
            id: crypto.randomUUID(),
            name: name.trim(),
            qty: Number(qty) || 1,
            checked: false,
            householdId,
          };
          const next = { items: [newItem, ...items] };

          await prisma.pageState.update({
            where: { householdId_page: { householdId, page: PAGE_KEY } },
            data: { data: next },
          });

          return res.status(200).json({ ok: true, householdId, data: { item: newItem } });
        }

        case 'PUT': {
          const { id, name, qty, checked } = req.body || {};
          if (!id || typeof id !== 'string') {
            return res.status(400).json({ error: 'Missing id' });
          }
          const nextItems = items.map((it) =>
            it.id === id
              ? {
                  ...it,
                  ...(typeof name === 'string' ? { name } : {}),
                  ...(qty !== undefined ? { qty: Number(qty) || 1 } : {}),
                  ...(checked !== undefined ? { checked: !!checked } : {}),
                }
              : it
          );

          await prisma.pageState.update({
            where: { householdId_page: { householdId, page: PAGE_KEY } },
            data: { data: { items: nextItems } },
          });

          const item = nextItems.find((it) => it.id === id);
          if (!item) return res.status(404).json({ error: 'Item not found' });

          return res.status(200).json({ ok: true, householdId, data: { item } });
        }

        case 'DELETE': {
          const { id } = req.body || {};
          if (!id || typeof id !== 'string') {
            return res.status(400).json({ error: 'Missing id' });
          }
          const nextItems = items.filter((it) => it.id !== id);

          await prisma.pageState.update({
            where: { householdId_page: { householdId, page: PAGE_KEY } },
            data: { data: { items: nextItems } },
          });

          return res.status(200).json({ ok: true, householdId });
        }

        default: {
          res.setHeader('Allow', 'GET,POST,PUT,DELETE');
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
