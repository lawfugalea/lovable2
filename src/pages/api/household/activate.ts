import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { prisma } from "@/lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).end("Method Not Allowed");
  }

  const session = (await getServerSession(req, res, authOptions)) as
    | { user?: { id?: string } }
    | null;

  if (!session?.user?.id) return res.status(401).json({ error: "Sign in required" });

  const { householdId } = req.body as { householdId?: string };
  if (!householdId) return res.status(400).json({ error: "Missing householdId" });

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id, householdId },
    select: { id: true },
  });
  if (!membership) return res.status(403).json({ error: "Not a member of this household" });

  await prisma.user.update({
    where: { id: session.user.id },
    data: { activeHouseholdId: householdId },
  });

  return res.status(200).json({ ok: true });
}
