// /src/pages/api/household/accept.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth-helpers';
import { InviteStatus, MemberRole } from '@prisma/client';

type Ok = { ok: true; householdId: string };
type Err = { error: string };

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // Logged-in user id (requires both req & res)
    const userId = await requireUser(req, res);

    // Accept token can come from body or query
    const token =
      (req.body && typeof req.body.token === 'string' && req.body.token) ||
      (typeof req.query.token === 'string' && req.query.token) ||
      '';

    if (!token) {
      return res.status(400).json({ error: 'Missing token' });
    }

    const invite = await prisma.invite.findUnique({
      where: { token },
      select: {
        id: true,
        householdId: true,
        email: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!invite) return res.status(404).json({ error: 'Invite not found' });
    if (invite.status !== InviteStatus.PENDING) {
      return res.status(400).json({ error: 'Invite is not pending' });
    }
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'Invite expired' });
    }

    // Optional: if invite targets a specific email, ensure current user matches
    if (invite.email) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (!user?.email || user.email.toLowerCase() !== invite.email.toLowerCase()) {
        return res.status(403).json({ error: 'Invite email does not match logged-in user' });
      }
    }

    const householdId = invite.householdId;

    // Create membership if it does not already exist
    const existingMembership = await prisma.membership.findFirst({
      where: { userId, householdId },
      select: { id: true },
    });

    if (!existingMembership) {
      await prisma.membership.create({
        data: {
          userId,
          householdId,
          role: MemberRole.MEMBER,
        },
      });
    }

    // Mark invite as accepted
    await prisma.invite.update({
      where: { token },
      data: {
        status: InviteStatus.ACCEPTED,
        acceptedById: userId,
        acceptedAt: new Date(),
      },
    });

    return res.status(200).json({ ok: true, householdId });
  } catch (e: any) {
    const msg = (e?.message || '').toLowerCase();
    const code = msg.includes('forbidden') ? 403 : msg.includes('unauthorized') ? 401 : 500;
    return res.status(code).json({ error: code === 500 ? 'Internal Server Error' : e.message });
  }
}
