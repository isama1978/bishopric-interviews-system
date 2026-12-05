import type { PrismaClient } from "@/generated/prisma/client";
import type { MemberSearchStore } from "../application/member-search";

type MemberDb = Pick<PrismaClient, "member">;

/**
 * `contains` de Prisma NO escapa los comodines de LIKE (`%`, `_`): se comprobó contra PostgreSQL real.
 * Se escapan acá (la barra invertida es el escape por defecto de PostgreSQL), para que el almacén
 * sea correcto aunque quien lo llame no haya normalizado antes el texto.
 */
const escapeLike = (token: string): string => token.replace(/[\\%_]/g, "\\$&");

/**
 * Adaptador de Prisma para la búsqueda por nombre. Del teléfono solo se mira si existe: ni siquiera
 * se descifra.
 */
export function createPrismaMemberSearchStore(db: MemberDb): MemberSearchStore {
  return {
    async searchActive(tokens, limit) {
      const members = await db.member.findMany({
        where: {
          isActive: true,
          AND: tokens.map((token) => ({ fullNameSearch: { contains: escapeLike(token) } })),
        },
        select: { id: true, fullName: true, phoneEnc: true },
        orderBy: [{ fullNameSearch: "asc" }, { id: "asc" }],
        take: limit,
      });
      return members.map(({ id, fullName, phoneEnc }) => ({
        id,
        fullName,
        hasPhone: phoneEnc !== null,
      }));
    },
  };
}
