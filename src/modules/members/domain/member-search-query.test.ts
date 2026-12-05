import { describe, expect, it } from "vitest";
import { MAX_SEARCH_TOKENS, searchTokens } from "./member-search-query";

describe("searchTokens", () => {
  it("pasa a minúsculas y sin acentos, y separa las palabras", () => {
    expect(searchTokens("Juan PÉREZ")).toEqual(["juan", "perez"]);
  });

  it("la ñ se busca como n, igual que se guarda en fullNameSearch", () => {
    expect(searchTokens("Núñez")).toEqual(["nunez"]);
  });

  it("ignora espacios de más, guiones y puntuación", () => {
    expect(searchTokens("  maría   josé-lópez, ")).toEqual(["maria", "jose", "lopez"]);
  });

  it("no repite palabras", () => {
    expect(searchTokens("juan juan perez")).toEqual(["juan", "perez"]);
  });

  it("con una consulta corta, vacía o que no es texto no hay palabras", () => {
    for (const query of ["", " ", "a", " a ", "%", null, undefined, 42, {}]) {
      expect(searchTokens(query)).toEqual([]);
    }
  });

  it("limita la cantidad de palabras y el largo de la consulta", () => {
    expect(searchTokens("aa bb cc dd ee ff gg")).toHaveLength(MAX_SEARCH_TOKENS);
    expect(searchTokens(`${"a".repeat(5000)}`)[0]).toHaveLength(100);
  });
});
