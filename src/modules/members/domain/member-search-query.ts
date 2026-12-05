import { normalizeName } from "@/shared/text";

/** Con menos letras que esto no se busca: devolvería casi todo el padrón. */
export const MIN_SEARCH_LENGTH = 2;
export const MAX_SEARCH_QUERY_LENGTH = 100;
export const MAX_SEARCH_TOKENS = 5;
export const MAX_SEARCH_RESULTS = 10;

/**
 * Pasa lo que escribió la persona a las palabras que se buscan en `fullNameSearch`: sin acentos, en
 * minúsculas y sin repetidos, así «perez juan» encuentra a «Juan Pérez». Con una consulta demasiado
 * corta (o que no es texto) no hay palabras y no se busca nada.
 */
export function searchTokens(query: unknown): string[] {
  if (typeof query !== "string") return [];
  const normalized = normalizeName(query.slice(0, MAX_SEARCH_QUERY_LENGTH));
  if (normalized.length < MIN_SEARCH_LENGTH) return [];
  const words = normalized.split(" ").filter((word) => word !== "");
  return [...new Set(words)].slice(0, MAX_SEARCH_TOKENS);
}
