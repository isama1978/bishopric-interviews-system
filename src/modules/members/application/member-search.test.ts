import { describe, expect, it } from "vitest";
import {
  searchMembers,
  type MemberSearchDeps,
  type MemberSearchItem,
  type MemberSearchStore,
} from "./member-search";

function fakeStore(items: MemberSearchItem[] = []) {
  const calls: { tokens: readonly string[]; limit: number }[] = [];
  const store: MemberSearchStore = {
    async searchActive(tokens, limit) {
      calls.push({ tokens, limit });
      return items;
    },
  };
  const deps: MemberSearchDeps = { store };
  return { deps, calls };
}

describe("searchMembers", () => {
  it("busca con las palabras normalizadas y un máximo de resultados", async () => {
    const found = [{ id: "m1", fullName: "Juan Pérez", hasPhone: true }];
    const { deps, calls } = fakeStore(found);
    await expect(searchMembers(deps, "PÉREZ juan")).resolves.toEqual(found);
    expect(calls).toEqual([{ tokens: ["perez", "juan"], limit: 10 }]);
  });

  it("con una consulta demasiado corta no consulta la base", async () => {
    const { deps, calls } = fakeStore([{ id: "m1", fullName: "Juan", hasPhone: false }]);
    for (const query of ["", "j", "  ", null, 5]) {
      await expect(searchMembers(deps, query)).resolves.toEqual([]);
    }
    expect(calls).toHaveLength(0);
  });
});
