// /src/lib/auth-helpers.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import { prisma } from '@/lib/prisma';
import type { MemberRole } from '@prisma/client';

/**
 * Return the logged-in user's id, or throw 401.
 * Some of your APIs import { requireUser } from '@/lib/auth-helpers',
 * so we export it here for compatibility.
 */
export async function requireUser(req: NextApiRequest, res: NextApiResponse): Promise<string> {
  const session = await getServerSession(req, res, authOptions);
  if (!session?.user?.id) {
    const err: any = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return session.user.id as string;
}

/**
 * Ensures the given user is a member of the household.
 * Throws Error('Forbidden') with status=403 if not.
 * Uses your Membership model.
 */
export async function ensureMember(userId: string, householdId: string): Promise<void> {
  const membership = await prisma.membership.findFirst({
    where: { userId, householdId },
    select: { id: true },
  });
  if (!membership) {
    const err: any = new Error('Forbidden');
    err.status = 403;
    throw err;
  }
}

/**
 * Resolve a valid householdId for the user.
 * - If candidate is provided and user belongs to it -> return candidate
 * - else return the first household the user belongs to
 * - if user belongs to none, create a private default household and owner membership
 */
export async function resolveActiveHouseholdId(
  userId: string,
  candidate?: string
): Promise<string> {
  if (candidate) {
    const ok = await prisma.membership.findFirst({
      where: { userId, householdId: candidate },
      select: { id: true },
    });
    if (ok) return candidate;
  }

  const existing = await prisma.membership.findFirst({
    where: { userId },
    select: { householdId: true },
    orderBy: { createdAt: 'asc' },
  });
  if (existing?.householdId) return existing.householdId;

  // Create a private default household for this user and an OWNER membership.
  const created = await prisma.household.create({
    data: {
      name: 'My Household',
      owner: { connect: { id: userId } }, // Household.ownerId
    },
    select: { id: true },
  });

  await prisma.membership.create({
    data: {
      userId,
      householdId: created.id,
      role: 'OWNER' as MemberRole,
    },
  });

  return created.id;
}
