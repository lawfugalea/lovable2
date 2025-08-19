// /src/lib/household-guard.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';
import { resolveActiveHouseholdId, ensureMember } from '@/lib/auth-helpers';

export type HouseholdGuardContext = { userId: string; householdId: string };

export async function getGuardContext(
  req: NextApiRequest,
  res: NextApiResponse
): Promise<HouseholdGuardContext | null> {
  const session = await getServerSession(req, res, authOptions);
  if (!session?.user?.id) return null;

  const userId = session.user.id as string;
  const candidate =
    typeof req.query.hid === 'string' && req.query.hid.trim().length > 0
      ? req.query.hid
      : undefined;

  const householdId = await resolveActiveHouseholdId(userId, candidate);
  await ensureMember(userId, householdId);

  return { userId, householdId };
}

export async function withHouseholdGuard<T>(
  req: NextApiRequest,
  res: NextApiResponse<T | { error: string }>,
  handler: (ctx: HouseholdGuardContext) => Promise<void>
) {
  const ctx = await getGuardContext(req, res);
  if (!ctx) {
    res.status(401).json({ error: 'Unauthorized' } as any);
    return;
  }
  await handler(ctx);
}
