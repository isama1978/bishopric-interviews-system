import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME_DEVELOPMENT,
  SESSION_COOKIE_NAME_PRODUCTION,
} from "@/shared/constants/auth.constants";

const isProduction = (): boolean => process.env.NODE_ENV === "production";

export const sessionCookieName = (): string =>
  isProduction() ? SESSION_COOKIE_NAME_PRODUCTION : SESSION_COOKIE_NAME_DEVELOPMENT;

/**
 * La cookie de sesión: `httpOnly` (el JavaScript de la página no puede leerla), `secure` en
 * producción, `sameSite=lax` y vence junto con la sesión. Solo se llama desde una acción de
 * servidor o un route handler.
 */
export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(sessionCookieName(), token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(sessionCookieName());
}

/** El token de la cookie, o `null` si no hay. Todavía no está validado: hay que pasarlo por `authenticate`. */
export async function readSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(sessionCookieName())?.value ?? null;
}
