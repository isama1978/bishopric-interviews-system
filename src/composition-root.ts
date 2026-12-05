/**
 * Raíz de composición.
 *
 * Es el ÚNICO lugar donde se instancian los adaptadores concretos
 * (repositorios Prisma, cifrado, reloj, fuente del padrón, etc.) y se
 * inyectan en los casos de uso. El resto del código solo conoce puertos
 * (interfaces) y nunca crea sus propias dependencias.
 *
 * Reglas:
 * - Solo ensambla: acá no hay reglas de negocio.
 * - Los adaptadores se crean una sola vez y se reutilizan.
 * - Las rutas, Server Actions y páginas piden sus casos de uso a este archivo.
 * - Las pruebas no lo usan: arman los casos de uso con dependencias falsas.
 * - Sin contenedor de dependencias: funciones y objetos simples.
 */

import type { MemberContactDeps } from "@/modules/members/application/member-contact";
import type { MemberImportDeps } from "@/modules/members/application/member-import";
import type { MemberSearchDeps } from "@/modules/members/application/member-search";
import { createPrismaMemberContactStore } from "@/modules/members/infrastructure/prisma-member-contact-store";
import { createPrismaMemberImportStore } from "@/modules/members/infrastructure/prisma-member-import-store";
import { createPrismaMemberSearchStore } from "@/modules/members/infrastructure/prisma-member-search-store";
import { createStaffAuth, type StaffAuth } from "@/modules/auth/application/staff-auth";
import type { StaffTokenDeps } from "@/modules/auth/application/staff-tokens";
import { createPrismaStaffAuthStore } from "@/modules/auth/infrastructure/prisma-staff-auth-store";
import { createPrismaStaffTokenStore } from "@/modules/auth/infrastructure/prisma-staff-token-store";
import { getEnv } from "@/shared/config/env";
import { createAesGcmCipher } from "@/shared/crypto/aes-gcm-cipher";
import { createBcryptPasswordHasher } from "@/shared/crypto/bcrypt-password-hasher";
import type { PasswordHasher } from "@/shared/crypto/password-hasher";
import type { TextCipher } from "@/shared/crypto/text-cipher";
import { getPrisma } from "@/shared/database/prisma";
import { systemClock } from "@/shared/time/system-clock";

/**
 * Cada pieza se crea la primera vez que se pide, no al cargar el módulo: así `next build` no
 * necesita las variables de entorno ni la base, y un error de configuración aparece (con el
 * nombre de la variable) recién cuando se usa.
 */
function once<T>(create: () => T): () => T {
  let instance: T | undefined;
  return () => (instance ??= create());
}

export const getPasswordHasher = once<PasswordHasher>(() => createBcryptPasswordHasher());

export const getCipher = once<TextCipher>(() => createAesGcmCipher(getEnv().APP_ENCRYPTION_KEY));

export const getStaffAuth = once<StaffAuth>(() =>
  createStaffAuth({
    store: createPrismaStaffAuthStore(getPrisma()),
    hasher: getPasswordHasher(),
    clock: systemClock,
  }),
);

export const getStaffTokenDeps = once<StaffTokenDeps>(() => ({
  store: createPrismaStaffTokenStore(getPrisma()),
  hasher: getPasswordHasher(),
  clock: systemClock,
}));

export const getMemberImportDeps = once<MemberImportDeps>(() => ({
  store: createPrismaMemberImportStore(getPrisma()),
  cipher: getCipher(),
  clock: systemClock,
}));

export const getMemberContactDeps = once<MemberContactDeps>(() => ({
  store: createPrismaMemberContactStore(getPrisma()),
  cipher: getCipher(),
}));

export const getMemberSearchDeps = once<MemberSearchDeps>(() => ({
  store: createPrismaMemberSearchStore(getPrisma()),
}));
