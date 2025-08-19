// /src/lib/prisma.ts
import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

const prismaClient = global.__prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  global.__prisma = prismaClient;
}

/**
 * Export both named and default so either import style works:
 *   import { prisma } from '@/lib/prisma'
 *   import prisma from '@/lib/prisma'
 */
export const prisma = prismaClient;
export default prismaClient;
