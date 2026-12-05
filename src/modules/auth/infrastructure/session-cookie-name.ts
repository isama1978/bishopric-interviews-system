import {
  SESSION_COOKIE_NAME_DEVELOPMENT,
  SESSION_COOKIE_NAME_PRODUCTION,
} from "@/shared/constants/auth.constants";

/** El nombre de la cookie de sesión. Está aparte para que el `proxy` lo use sin traer nada más. */
export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? SESSION_COOKIE_NAME_PRODUCTION
    : SESSION_COOKIE_NAME_DEVELOPMENT;
}
