// /src/lib/auth-helpers.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import { prisma } from '@/lib/prisma';
import type { MemberRole } from '@prisma/client';

/**
 * Return the logged-in user's id, or throw 401.
 * Usage: const userId = await requireUser(req, res)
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
 * Ensures the given user is the OWNER of the household.
 * We consider owner strictly as Household.ownerId === userId.
 */
export async function ensureOwner(userId: string, householdId: string): Promise<void> {
  const household = await prisma.household.findUnique({
    where: { id: householdId },
    select: { ownerId: true },
  });
  if (!household || household.ownerId !== userId) {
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
      owner: { connect: { id: userId } },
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

/**
 * Build an absolute accept URL for an invite token.
 * Example result: https://app.example.com/api/household/accept?token=abc
 * If you later move acceptance to a page route, just change the path below.
 */
export function acceptUrlForToken(req: NextApiRequest, token: string): string {
  const proto =
    (req.headers['x-forwarded-proto'] as string) ||
    (req.connection && (req.connection as any).encrypted ? 'https' : 'http') ||
    'http';
  const host = (req.headers['x-forwarded-host'] as string) || (req.headers['host'] as string);
  const base = `${proto}://${host}`;
  return `${base}/api/household/accept?token=${encodeURIComponent(token)}`;
}
