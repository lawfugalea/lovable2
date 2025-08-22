import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/pages/api/auth/[...nextauth]';

const COOKIE = 'hf_active_hid';
const cookieFor = (hid: string) =>
  `${COOKIE}=${encodeURIComponent(hid)}; Path=/; Max-Age=${60 * 60 * 24 * 90}; SameSite=Lax; HttpOnly`;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sess = (await getServerSession(req, res, authOptions as any)) as any;
  const userId = sess?.user?.id as string | undefined;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method === 'GET') {
    const hid = (req.cookies?.[COOKIE] as string | undefined) || '';
    if (hid) {
      const m = await prisma.membership.findFirst({ where: { userId, householdId: hid }, select: { id: true } });
      if (m) return res.status(200).json({ householdId: hid });
      // fall through if cookie exists but not valid anymore
    }
    // fallback to earliest membership (do not create anything here)
    const earliest = await prisma.membership.findFirst({
      where: { userId },
      select: { householdId: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!earliest) return res.status(404).json({ error: 'No household' });
    // set cookie for convenience
    res.setHeader('Set-Cookie', cookieFor(earliest.householdId));
    return res.status(200).json({ householdId: earliest.householdId });
  }

  if (req.method === 'POST') {
    const householdId = (req.body?.householdId as string | undefined) || '';
    if (!householdId) return res.status(400).json({ error: 'Missing householdId' });
    const m = await prisma.membership.findFirst({ where: { userId, householdId }, select: { id: true } });
    if (!m) return res.status(403).json({ error: 'Forbidden: not a member' });
    res.setHeader('Set-Cookie', cookieFor(householdId));
    return res.status(200).json({ ok: true, householdId });
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).end('Method Not Allowed');
}
