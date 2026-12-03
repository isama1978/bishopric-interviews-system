import type { SessionUser, StaffAuth } from "../application/staff-auth";
import { assertCan, type Actor, type Permission, type Resource } from "../domain/permissions";
import { readSessionToken } from "./session-cookie";

/** El usuario de la sesión actual, o `null` si no hay sesión o ya no es válida. */
export async function getCurrentUser(auth: StaffAuth): Promise<SessionUser | null> {
  const token = await readSessionToken();
  return token === null ? null : auth.authenticate(token);
}

/**
 * La guarda de todo lo que hace el servidor (8.11): sin sesión lanza «no autenticado»; sin permiso,
 * «prohibido». El usuario sale de la sesión del servidor, nunca de lo que mande el navegador.
 */
export async function requireActor(
  auth: StaffAuth,
  permission: Permission,
  resource?: Resource,
): Promise<Actor> {
  const user = await getCurrentUser(auth);
  const actor: Actor | null =
    user === null ? null : { staffUserId: user.staffUserId, role: user.role };
  assertCan(actor, permission, resource);
  return actor;
}
