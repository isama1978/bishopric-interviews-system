import { DEFAULT_TIMEZONE } from "@/shared/constants/scheduling.constants";
import { STAFF_TOKEN_PURPOSES } from "@/shared/constants/auth.constants";
import { toLocalParts } from "@/shared/time/time-zone";
import { buildStaffLink, type IssueLinkResult } from "./staff-tokens";

export interface StaffLinkReport {
  ok: boolean;
  text: string;
}

const PURPOSE_LABEL = {
  ACTIVATION: "activación",
  PASSWORD_RESET: "restablecimiento de contraseña",
} as const;

const MINUTES_PER_HOUR = 60;
const pad2 = (value: number): string => String(value).padStart(2, "0");

/** «27/11/2026 12:00» en hora de Córdoba, igual en cualquier máquina (no depende de la configuración regional). */
function formatExpiry(date: Date): string {
  const { date: isoDate, minuteOfDay } = toLocalParts(date, DEFAULT_TIMEZONE);
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year} ${pad2(Math.floor(minuteOfDay / MINUTES_PER_HOUR))}:${pad2(minuteOfDay % MINUTES_PER_HOUR)}`;
}

/** El texto que imprime el comando `auth:activation-link`. El enlace se muestra una sola vez. */
export function createStaffLinkReport(
  result: IssueLinkResult,
  context: { username: string; baseUrl: string },
): StaffLinkReport {
  if (result.status === "USER_NOT_FOUND") {
    return {
      ok: false,
      text: `No existe el usuario «${context.username}». ¿Se corrió el seed (npm run db:seed)?`,
    };
  }
  if (result.status === "USER_INACTIVE") {
    return {
      ok: false,
      text: `El usuario «${context.username}» está dado de baja: no se le puede generar un enlace.`,
    };
  }
  const label = PURPOSE_LABEL[result.purpose];
  const lines = [
    `Enlace de ${label} para «${result.user.username}» (${result.user.displayName}):`,
    "",
    `  ${buildStaffLink(context.baseUrl, result.purpose, result.token)}`,
    "",
    `Vence el ${formatExpiry(result.expiresAt)} (hora de Córdoba) y se puede usar una sola vez.`,
    "Cópielo ahora: no se vuelve a mostrar. Si lo pierde, genere otro (el anterior queda sin efecto).",
  ];
  if (result.purpose === STAFF_TOKEN_PURPOSES.PASSWORD_RESET) {
    lines.push("Al usarlo se cierran todas las sesiones abiertas de esa persona.");
  }
  return { ok: true, text: lines.join("\n") };
}
