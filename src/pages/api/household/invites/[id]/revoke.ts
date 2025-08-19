// /src/pages/api/household/invites/[id]/revoke.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireUser, ensureOwner } from '@/lib/auth-helpers';

type Ok = { ok: true };
type Err = { error: string };

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const id = req.query.id;
    if (typeof id !== 'string') {
      return res.status(400).json({ error: 'Invalid invite id' });
    }

    // ✅ requireUser returns a string userId and needs BOTH req & res
    const userId = await requireUser(req, res);

    const invite = await prisma.invite.findUnique({
      where: { id },
      select: { id: true, status: true, householdId: true },
    });
    if (!invite) return res.status(404).json({ error: 'Invite not found' });
    if (invite.status !== 'PENDING') {
      return res.status(400).json({ error: 'Invite not pending' });
    }

    // Only the OWNER of the household can revoke
    await ensureOwner(userId, invite.householdId);

    await prisma.invite.update({
      where: { id },
      data: { status: 'REVOKED' },
    });

    return res.status(200).json({ ok: true });
  } catch (e: any) {
    const msg = (e?.message || '').toLowerCase();
    const code = msg.includes('forbidden') ? 403 : msg.includes('unauthorized') ? 401 : 500;
    return res.status(code).json({ error: code === 500 ? 'Internal Server Error' : e.message });
  }
}
