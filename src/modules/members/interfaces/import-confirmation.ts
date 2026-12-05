import type { ImportScreenState } from "../application/member-import-screen";

/** Lo que hace falta saber para decidir si el botón «Confirmar» se puede apretar. */
export interface ConfirmInput {
  /** Lo último que mostró la pantalla (`null` si todavía no se revisó ningún archivo). */
  state: ImportScreenState | null;
  /** Hay un archivo elegido en el formulario. */
  hasFile: boolean;
  /** La persona tildó el casillero de la advertencia por bajas masivas. */
  acknowledged: boolean;
  /** Hay un envío en curso. */
  pending: boolean;
}

/** La advertencia por bajas masivas que hay que mostrar, o `null` si no corresponde. */
export function removalWarningOf(state: ImportScreenState | null): string | null {
  if (state === null) return null;
  if (state.kind === "preview" || state.kind === "needsConfirmation") {
    return state.largeRemovalWarning;
  }
  return null;
}

/**
 * ¿Se puede confirmar la importación? Solo después de revisar un archivo que sí cambiaría algo y,
 * si hay advertencia por bajas masivas, con el casillero tildado.
 */
export function canConfirmImport({ state, hasFile, acknowledged, pending }: ConfirmInput): boolean {
  if (pending || !hasFile || state === null) return false;
  if (state.kind === "preview" && !state.hasChanges) return false;
  if (state.kind !== "preview" && state.kind !== "needsConfirmation") return false;
  return removalWarningOf(state) === null || acknowledged;
}
