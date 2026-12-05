import type { PrismaClient } from "@/generated/prisma/client";
import type { MemberContactStore } from "../application/member-contact";

type MemberDb = Pick<PrismaClient, "member">;

/** Adaptador de Prisma para la edición del teléfono. */
export function createPrismaMemberContactStore(db: MemberDb): MemberContactStore {
  return {
    find(memberId) {
      return db.member.findUnique({
        where: { id: memberId },
        select: { id: true, fullName: true, phoneEnc: true, isActive: true },
      });
    },

    /** Una sola sentencia que exige `isActive`: no se le carga un teléfono a quien la importación dio de baja. */
    async setPhone(memberId, phoneEnc, isManual) {
      const { count } = await db.member.updateMany({
        where: { id: memberId, isActive: true },
        data: { phoneEnc, phoneIsManual: isManual },
      });
      return count > 0;
    },
  };
}
