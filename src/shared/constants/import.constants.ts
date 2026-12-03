/** Columnas del CSV que genera el exportador del padrón. El orden no importa: se buscan por nombre. */
export const MEMBER_CSV_COLUMNS = ["uuid", "fullName", "phone", "email"] as const;
export type MemberCsvColumn = (typeof MEMBER_CSV_COLUMNS)[number];

/** Límites de seguridad: el padrón real tiene unas 469 filas. */
export const MAX_IMPORT_ROWS = 5000;
export const MAX_NAME_LENGTH = 200;
export const MAX_PHONE_LENGTH = 40;
export const MAX_EMAIL_LENGTH = 254;

export const CSV_BOM = "\uFEFF";
export const CSV_PARSE_ERROR_MESSAGE = "El archivo no tiene un formato CSV válido.";

/** La importación escribe en lotes para no pasar el límite de tiempo de las funciones. */
export const IMPORT_BATCH_SIZE = 100;

/**
 * Salvaguarda contra un archivo incompleto: si faltan más de este porcentaje de los miembros
 * activos (y al menos la cantidad mínima), hace falta una confirmación aparte antes de borrar.
 */
export const LARGE_REMOVAL_RATIO = 0.2;
export const LARGE_REMOVAL_MIN_COUNT = 10;

/** Archivo subido desde la pantalla: una acción de servidor de Next acepta hasta 1 MB por defecto. */
export const MAX_IMPORT_FILE_BYTES = 1_000_000;
export const IMPORT_FILE_EXTENSION = ".csv";
/** Aparece cuando un archivo no está en UTF-8 (por ejemplo, un CSV guardado desde Excel en Windows). */
export const REPLACEMENT_CHARACTER = "\uFFFD";
/** Cuántos problemas por línea se muestran en pantalla; el resto se resume en un conteo. */
export const MAX_LISTED_PROBLEMS = 50;
