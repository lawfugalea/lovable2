// /src/pages/api/household/invites/[id]/resend.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import {
  requireUser,
  ensureOwner,
  acceptUrlForToken,
} from '@/lib/auth-helpers';

type Ok = { ok: true; inviteId: string; acceptUrl: string };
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

    // Make sure we have a logged-in user (note: pass BOTH req & res)
    const userId = await requireUser(req, res);

    // Get the invite and household
    const invite = await prisma.invite.findUnique({
      where: { id },
      select: { id: true, token: true, householdId: true, status: true, email: true },
    });
    if (!invite) return res.status(404).json({ error: 'Invite not found' });

    // Only the household OWNER can resend invites
    await ensureOwner(userId, invite.householdId);

    // Build the accept URL (used by your email)
    const acceptUrl = acceptUrlForToken(req, invite.token);

    // If you have a mailer, call it here. Example:
    // await sendInviteEmail({ to: invite.email!, acceptUrl });

    // Optionally bump updatedAt to reflect resend
    await prisma.invite.update({
      where: { id: invite.id },
      data: { updatedAt: new Date() },
    });

    return res.status(200).json({ ok: true, inviteId: invite.id, acceptUrl });
  } catch (e: any) {
    const msg = (e?.message || '').toLowerCase();
    const code = msg.includes('forbidden') ? 403 : msg.includes('unauthorized') ? 401 : 500;
    return res.status(code).json({ error: code === 500 ? 'Internal Server Error' : e.message });
  }
}
