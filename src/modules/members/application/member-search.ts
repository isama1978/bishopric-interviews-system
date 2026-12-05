import { MAX_SEARCH_RESULTS, searchTokens } from "../domain/member-search-query";

/** Un resultado de la búsqueda. Nunca lleva el teléfono ni el correo: solo si hay teléfono. */
export interface MemberSearchItem {
  id: string;
  fullName: string;
  hasPhone: boolean;
}

/** Lo único que la búsqueda necesita de la base. */
export interface MemberSearchStore {
  /** Miembros activos cuyo `fullNameSearch` contiene todas las palabras, en orden alfabético. */
  searchActive(tokens: readonly string[], limit: number): Promise<MemberSearchItem[]>;
}

export interface MemberSearchDeps {
  store: MemberSearchStore;
}

/** Busca miembros activos por nombre (autocompletado). Una consulta demasiado corta no consulta la base. */
export async function searchMembers(
  deps: MemberSearchDeps,
  query: unknown,
): Promise<MemberSearchItem[]> {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return [];
  return deps.store.searchActive(tokens, MAX_SEARCH_RESULTS);
}
