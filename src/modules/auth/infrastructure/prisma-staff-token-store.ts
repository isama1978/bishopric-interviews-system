import type { PrismaClient } from "@/generated/prisma/client";
import type { StaffTokenStore, StaffTokenUser } from "../application/staff-tokens";

type TokenDb = Pick<PrismaClient, "staffToken" | "staffUser" | "$transaction">;

const USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  isActive: true,
  passwordHash: true,
} as const;

function toUser(row: {
  id: string;
  username: string;
  displayName: string;
  isActive: boolean;
  passwordHash: string | null;
}): StaffTokenUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    isActive: row.isActive,
    hasPassword: row.passwordHash !== null,
  };
}

/** Adaptador de Prisma para los enlaces de activación y de restablecimiento del personal. */
export function createPrismaStaffTokenStore(db: TokenDb): StaffTokenStore {
  return {
    async findUserById(staffUserId) {
      const row = await db.staffUser.findUnique({
        where: { id: staffUserId },
        select: USER_SELECT,
      });
      return row === null ? null : toUser(row);
    },

    async findUserByUsername(username) {
      const row = await db.staffUser.findUnique({ where: { username }, select: USER_SELECT });
      return row === null ? null : toUser(row);
    },

    async invalidatePendingTokens(staffUserId, purpose, now) {
      await db.staffToken.updateMany({
        where: { staffUserId, purpose, usedAt: null },
        data: { usedAt: now },
      });
    },

    async createToken({ staffUserId, purpose, tokenHash, expiresAt, issuedById }) {
      await db.staffToken.create({
        data: { staffUserId, purpose, tokenHash, expiresAt, issuedById },
      });
    },

    async findToken(tokenHash) {
      const row = await db.staffToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          purpose: true,
          expiresAt: true,
          usedAt: true,
          staffUser: { select: USER_SELECT },
        },
      });
      if (row === null) return null;
      return {
        id: row.id,
        purpose: row.purpose,
        expiresAt: row.expiresAt,
        usedAt: row.usedAt,
        user: toUser(row.staffUser),
      };
    },

    // Una sola transacción: si dos pedidos usan el mismo enlace a la vez, solo uno lo consume.
    completeWithPassword({ tokenId, staffUserId, passwordHash, now }) {
      return db.$transaction(async (tx) => {
        const consumed = await tx.staffToken.updateMany({
          where: { id: tokenId, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (consumed.count !== 1) return false;
        await tx.staffUser.update({
          where: { id: staffUserId },
          data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
        });
        await tx.staffSession.deleteMany({ where: { staffUserId } });
        return true;
      });
    },
  };
}
