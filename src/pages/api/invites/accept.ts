// src/pages/api/invites/accept.ts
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
    const { token } = (req.body || {}) as { token?: string };
    if (!token) return res.status(400).send('token is required');

    const invite = await prisma.invite.findUnique({ where: { token } });
    if (!invite) return res.status(404).send('Invite not found');

    if (invite.status !== 'PENDING') return res.status(400).send('Invite not pending');
    if (invite.expiresAt < new Date()) return res.status(400).send('Invite expired');

    // If email-bound invite, enforce match
    if (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase()) {
      return res.status(403).send('Invite email does not match your account');
    }

    // Idempotent membership
    await prisma.membership.upsert({
      where: { userId_householdId: { userId: user.id, householdId: invite.householdId } },
      update: {},
      create: { userId: user.id, householdId: invite.householdId, role: invite.role },
    });

    await prisma.invite.update({
      where: { id: invite.id },
      data: { status: 'ACCEPTED', acceptedById: user.id, acceptedAt: new Date() },
    });

    return res.status(200).json({ ok: true, householdId: invite.householdId });
  } catch (e: any) {
    return res.status(e?.status || 500).send(e?.message || 'Server error');
  }
}
