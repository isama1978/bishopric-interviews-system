import type { MemberSearchItem } from "../application/member-search";

/** Respuesta de la búsqueda para la pantalla: los resultados, o un mensaje si algo falló. */
export interface MemberSearchResponse {
  items: MemberSearchItem[];
  message: string | null;
}

/** Estado del formulario del teléfono. */
export interface PhoneFormState {
  status: "idle" | "saved" | "error";
  message: string | null;
  /** Lo último que se escribió en el campo, para no perderlo si hubo un error (`null`: todavía nada). */
  typed: string | null;
  /** El teléfono que hay guardado ahora ("" si no tiene). */
  saved: string;
}
