import type { PrismaClient } from "@/generated/prisma/client";
import type { StaffAuthStore } from "../application/staff-auth";

type AuthDb = Pick<PrismaClient, "staffUser" | "staffSession">;

/** Adaptador de Prisma para el inicio de sesión y las sesiones del personal. */
export function createPrismaStaffAuthStore(db: AuthDb): StaffAuthStore {
  return {
    findByUsername: (username) =>
      db.staffUser.findUnique({
        where: { username },
        select: {
          id: true,
          username: true,
          displayName: true,
          role: true,
          passwordHash: true,
          isActive: true,
          failedLoginCount: true,
          lockedUntil: true,
        },
      }),

    // `increment` se resuelve dentro de la base: dos intentos a la vez no se pisan el conteo.
    async registerFailedLogin(staffUserId) {
      const updated = await db.staffUser.update({
        where: { id: staffUserId },
        data: { failedLoginCount: { increment: 1 } },
        select: { failedLoginCount: true },
      });
      return updated.failedLoginCount;
    },

    async lockAccount(staffUserId, until) {
      await db.staffUser.update({
        where: { id: staffUserId },
        data: { lockedUntil: until, failedLoginCount: 0 },
      });
    },

    async recordSuccessfulLogin(staffUserId) {
      await db.staffUser.update({
        where: { id: staffUserId },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    },

    async createSession({ staffUserId, tokenHash, expiresAt }) {
      await db.staffSession.create({ data: { staffUserId, tokenHash, expiresAt } });
    },

    async findSession(tokenHash) {
      const session = await db.staffSession.findUnique({
        where: { tokenHash },
        select: {
          expiresAt: true,
          staffUser: { select: { id: true, role: true, displayName: true, isActive: true } },
        },
      });
      if (session === null) return null;
      const { id, role, displayName, isActive } = session.staffUser;
      return {
        expiresAt: session.expiresAt,
        user: { staffUserId: id, role, displayName, isActive },
      };
    },

    async deleteSession(tokenHash) {
      await db.staffSession.deleteMany({ where: { tokenHash } });
    },

    async deleteSessionsOf(staffUserId) {
      await db.staffSession.deleteMany({ where: { staffUserId } });
    },

    async deleteExpiredSessions(now) {
      await db.staffSession.deleteMany({ where: { expiresAt: { lt: now } } });
    },
  };
}
