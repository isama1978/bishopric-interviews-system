/**
 * Genera el enlace de activación (o de restablecimiento) de una persona del personal y lo imprime
 * en la terminal. Es para la instalación inicial, cuando todavía no hay nadie que pueda hacerlo
 * desde el dashboard, y como recurso de emergencia si alguien queda sin poder entrar.
 *
 *   npm run auth:activation-link              (para el usuario «secretario» del seed)
 *   npm run auth:activation-link -- <usuario>
 */
import { createStaffLinkReport } from "@/modules/auth/application/staff-link-report";
import { issueStaffLink } from "@/modules/auth/application/staff-tokens";
import { createPrismaStaffTokenStore } from "@/modules/auth/infrastructure/prisma-staff-token-store";
import { getAppBaseUrl } from "@/shared/config/app-url";
import { createBcryptPasswordHasher } from "@/shared/crypto/bcrypt-password-hasher";
import { getPrisma } from "@/shared/database/prisma";
import { systemClock } from "@/shared/time/system-clock";

const DEFAULT_USERNAME = "secretario";

async function main(): Promise<void> {
  const username = process.argv[2] ?? DEFAULT_USERNAME;
  const prisma = getPrisma();
  try {
    const result = await issueStaffLink(
      {
        store: createPrismaStaffTokenStore(prisma),
        hasher: createBcryptPasswordHasher(),
        clock: systemClock,
      },
      { username },
      null,
    );
    const report = createStaffLinkReport(result, { username, baseUrl: getAppBaseUrl() });
    console.log(report.text);
    process.exitCode = report.ok ? 0 : 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("No se pudo generar el enlace:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
