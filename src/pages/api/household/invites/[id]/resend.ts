import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { requireUser, ensureOwner, acceptUrlForToken } from '@/lib/auth-helpers';
import { sendInviteEmail } from '@/lib/resend';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).send('Method Not Allowed');
    }

    const { user } = await requireUser(req);
    const { id } = req.query as { id: string };
    const invite = await prisma.invite.findUnique({ where: { id } });
    if (!invite) return res.status(404).send('Invite not found');
    if (invite.status !== 'PENDING') return res.status(400).send('Invite not pending');

    await ensureOwner(user.id, invite.householdId);
    if (!invite.email) return res.status(400).send('Invite has no email');

    const acceptUrl = acceptUrlForToken(invite.token);
    const hh = await prisma.household.findUnique({ where: { id: invite.householdId } });

    await sendInviteEmail({
      to: invite.email,
      acceptUrl,
      householdName: hh?.name || 'your household',
      invitedByName: user.name,
    });

    const result = await sendInviteEmail({
  to: invite.email,
  acceptUrl,
  householdName: hh?.name || 'your household',
  invitedByName: user.name,
});

return res.status(result.ok ? 200 : 500).json(result.ok ? { ok: true } : { ok: false, error: result.error });

    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(e?.status || 500).send(e?.message || 'Server error');
  }
}
