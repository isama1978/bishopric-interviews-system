import { redirect } from "next/navigation";
import { cache } from "react";
import { getStaffAuth } from "@/composition-root";
import { ROUTES } from "@/shared/constants/routes";
import type { SessionUser } from "../application/staff-auth";
import { can, type Permission } from "../domain/permissions";
import { getCurrentUser } from "../infrastructure/current-actor";

/** El usuario de la sesión, consultado una sola vez por pedido aunque varias partes de la página lo pidan. */
export const getSessionUser = cache((): Promise<SessionUser | null> =>
  getCurrentUser(getStaffAuth()),
);

/** Para las páginas del personal: sin sesión válida, manda a iniciar sesión. */
export async function requireSignedIn(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (user === null) redirect(ROUTES.login);
  return user;
}

/** Para una página que exige un permiso: sin sesión va al inicio de sesión; sin permiso, vuelve al panel. */
export async function requirePagePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireSignedIn();
  if (!can({ staffUserId: user.staffUserId, role: user.role }, permission)) redirect(ROUTES.panel);
  return user;
}
