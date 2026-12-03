/** Con el prefijo `__Host-` el navegador exige cookie segura, de todo el sitio y sin dominio: más difícil de falsificar. */
export const SESSION_COOKIE_NAME_PRODUCTION = "__Host-session";
/** En desarrollo se usa http://localhost, donde ese prefijo no se acepta. */
export const SESSION_COOKIE_NAME_DEVELOPMENT = "session";

/** Un token de sesión real mide 43 caracteres; se descarta lo desmesurado sin consultar la base. */
export const MAX_SESSION_TOKEN_LENGTH = 128;

/**
 * Contraseña de relleno para igualar el tiempo de respuesta cuando el usuario no existe: así no se
 * nota cuáles usuarios existen por lo que tarda el inicio de sesión.
 */
export const TIMING_DUMMY_PASSWORD = "contraseña-de-relleno-para-igualar-tiempos";

/** Para qué se emite un enlace del personal. */
export const STAFF_TOKEN_PURPOSES = {
  ACTIVATION: "ACTIVATION",
  PASSWORD_RESET: "PASSWORD_RESET",
} as const;
export type StaffTokenPurpose = (typeof STAFF_TOKEN_PURPOSES)[keyof typeof STAFF_TOKEN_PURPOSES];

/** Rutas de las pantallas donde se usa cada enlace. */
export const STAFF_TOKEN_PATHS: Readonly<Record<StaffTokenPurpose, string>> = {
  ACTIVATION: "/activar",
  PASSWORD_RESET: "/restablecer",
};

/** Largo mínimo de la contraseña del personal (el máximo, 72 bytes, lo impone bcrypt). */
export const MIN_PASSWORD_LENGTH = 10;

export const DEFAULT_APP_BASE_URL = "http://localhost:3000";
export const INVALID_APP_BASE_URL_MESSAGE =
  "APP_BASE_URL tiene que ser una dirección http o https válida, y en producción tiene que ser https.";
