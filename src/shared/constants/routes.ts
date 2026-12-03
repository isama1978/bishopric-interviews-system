/** Direcciones de las pantallas del personal. */
export const ROUTES = {
  home: "/",
  login: "/iniciar-sesion",
  panel: "/panel",
  importMembers: "/importar",
  activate: "/activar",
  resetPassword: "/restablecer",
} as const;

/** Se agrega a la dirección de inicio de sesión después de elegir la contraseña, para mostrar un aviso. */
export const ACTIVATED_QUERY = "activada=1";
