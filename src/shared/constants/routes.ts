/** Direcciones de las pantallas del personal. */
export const ROUTES = {
  home: "/",
  login: "/iniciar-sesion",
  panel: "/panel",
  importMembers: "/importar",
  members: "/miembros",
  activate: "/activar",
  resetPassword: "/restablecer",
} as const;

/** Ficha de un miembro (teléfono). */
export const memberPath = (memberId: string): string =>
  `${ROUTES.members}/${encodeURIComponent(memberId)}`;

/** Se agrega a la dirección de inicio de sesión después de elegir la contraseña, para mostrar un aviso. */
export const ACTIVATED_QUERY = "activada=1";
