// src/pages/api/household/activate.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).end("Method Not Allowed");
  }

  const session = (await getServerSession(req, res, authOptions)) as
    | { user?: { id?: string; email?: string | null } }
    | null;

  const sid = session?.user?.id;
  if (!sid) return res.status(401).json({ error: "Sign in required" });

  const { householdId } = (req.body ?? {}) as { householdId?: string };
  if (!householdId) return res.status(400).json({ error: "Missing householdId" });

  // Only allow switching to a household the user is a member of
  const membership = await prisma.membership.findFirst({
    where: { userId: sid, householdId },
    select: { id: true },
  });
  if (!membership) return res.status(403).json({ error: "Not a member of that household" });

  await prisma.user.update({
    where: { id: sid },
    data: { activeHouseholdId: householdId },
  });

  return res.status(200).json({ ok: true });
}
