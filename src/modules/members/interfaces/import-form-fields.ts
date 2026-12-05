/** Nombres de los campos del formulario de importación: los comparten la pantalla y la acción del servidor. */
export const IMPORT_FIELDS = {
  file: "file",
  intent: "intent",
  confirmLargeRemoval: "confirmLargeRemoval",
} as const;

export const IMPORT_INTENTS = { preview: "preview", apply: "apply" } as const;

export type ImportIntent = (typeof IMPORT_INTENTS)[keyof typeof IMPORT_INTENTS];

/** Valor que se envía en `confirmLargeRemoval` cuando la persona tildó el casillero. */
export const CHECKED_VALUE = "on";
