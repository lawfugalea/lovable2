// src/pages/api/household/invites/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { requireUser, ensureOwner, acceptUrlForToken } from '@/lib/auth-helpers';
import { sendInviteEmail } from '@/lib/resend';
import { randomBytes } from 'crypto';

const DAYS = 7;

function json(res: NextApiResponse, code: number, body: any) {
  res.status(code).json(body);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { user } = await requireUser(req);

    if (req.method === 'GET') {
      const { householdId } = req.query as { householdId?: string };
      if (!householdId) return res.status(400).send('householdId is required');
      await ensureOwner(user.id, householdId);

      const invites = await prisma.invite.findMany({
        where: { householdId, status: { in: ['PENDING'] } },
        orderBy: { createdAt: 'desc' },
      });
      return json(res, 200, { invites });
    }

    if (req.method === 'POST') {
      const { householdId, email, role } = (req.body || {}) as {
        householdId?: string;
        email?: string;
        role?: 'OWNER' | 'MEMBER';
      };
      if (!householdId) return res.status(400).send('householdId is required');
      await ensureOwner(user.id, householdId);

      const token = randomBytes(24).toString('hex'); // unguessable
      const expiresAt = new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000);

      const invite = await prisma.invite.create({
        data: {
          householdId,
          email: email?.toLowerCase(),
          role: role === 'OWNER' ? 'OWNER' : 'MEMBER',
          token,
          status: 'PENDING',
          expiresAt,
          invitedById: user.id,
        },
      });

      const acceptUrl = acceptUrlForToken(invite.token);

      // Optional email
     

let emailStatus: { ok: boolean; error?: string } | undefined;

if (email) {
  const hh = await prisma.household.findUnique({ where: { id: householdId } });
  const result = await sendInviteEmail({
    to: email,
    acceptUrl,
    householdName: hh?.name || 'your household',
    invitedByName: user.name,
  });
  emailStatus = result.ok ? { ok: true } : { ok: false, error: result.error };
}

return json(res, 201, {
  id: invite.id,
  // don’t leak token in prod; acceptUrl is safe to show
  acceptUrl,
  expiresAt,
  status: invite.status,
  email: invite.email,
  role: invite.role,
  emailStatus, // <-- NEW: see if sending worked
});
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end('Method Not Allowed');
  } catch (e: any) {
    const status = e?.status || 500;
    return res.status(status).send(e?.message || 'Server error');
  }
}
