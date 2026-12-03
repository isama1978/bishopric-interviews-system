import type { PrismaClient } from "@/generated/prisma/client";
import type { MemberImportStore } from "../application/member-import";

/** Alcanza con el cliente normal o con el de una transacción: solo se usa `member`. */
type MemberDb = Pick<PrismaClient, "member">;

/**
 * Adaptador de Prisma para la importación del padrón.
 *
 * - Cada operación recibe un lote chico. `createMany`, `deleteMany`, `archiveMany` y `markSynced` son
 *   una sola sentencia SQL, así que cada lote se aplica completo o no se aplica (ya es una transacción).
 * - `createMany` no usa `skipDuplicates`: el plan ya sabe que esos uuid no existen, y si aparece uno
 *   repetido (otra importación en paralelo) es mejor que falle a que se pierda en silencio.
 * - `updateMany` actualiza fila por fila (cada miembro cambia distinto). Un corte a la mitad no daña
 *   nada: la importación recalcula el plan y completa lo que faltó.
 * - `deleteMany` solo borra a quien NO tiene entrevistas, aunque se la pidan por id: el historial
 *   de entrevistas nunca se pierde, ni siquiera si alguien reservó justo mientras se importaba.
 */
export function createPrismaMemberImportStore(db: MemberDb): MemberImportStore {
  return {
    async listAll() {
      const members = await db.member.findMany({
        select: {
          id: true,
          churchUuid: true,
          fullName: true,
          phoneEnc: true,
          emailEnc: true,
          phoneIsManual: true,
          emailIsManual: true,
          isActive: true,
          _count: { select: { interviews: true } },
        },
        orderBy: { id: "asc" },
      });
      return members.map(({ _count, ...member }) => ({
        ...member,
        hasInterviews: _count.interviews > 0,
      }));
    },

    async createMany(batch) {
      await db.member.createMany({ data: batch });
    },

    async updateMany(batch) {
      await Promise.all(batch.map(({ id, ...data }) => db.member.update({ where: { id }, data })));
    },

    async archiveMany(ids) {
      await db.member.updateMany({
        where: { id: { in: ids } },
        data: {
          isActive: false,
          phoneEnc: null,
          emailEnc: null,
          phoneIsManual: false,
          emailIsManual: false,
        },
      });
    },

    async deleteMany(ids) {
      await db.member.deleteMany({ where: { id: { in: ids }, interviews: { none: {} } } });
    },

    async markSynced(ids, at) {
      await db.member.updateMany({ where: { id: { in: ids } }, data: { lastSyncedAt: at } });
    },
  };
}
