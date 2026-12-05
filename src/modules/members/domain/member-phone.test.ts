import { describe, expect, it } from "vitest";
import { manualPhoneSchema } from "./member-phone";

function parse(value: unknown) {
  return manualPhoneSchema.safeParse(value);
}

describe("manualPhoneSchema", () => {
  it.each([
    "+54 9 351 123-4567",
    "351 1234567",
    "(0351) 123 4567",
    "+5493511234567",
    "351.123.4567",
  ])("acepta %s tal como se escribió", (value) => {
    const result = parse(value);
    expect(result.success && result.data).toBe(value);
  });

  it("quita los espacios de los extremos", () => {
    const result = parse("  351 1234567  ");
    expect(result.success && result.data).toBe("351 1234567");
  });

  it("vacío o solo espacios significa borrar: da null", () => {
    for (const value of ["", "   "]) {
      const result = parse(value);
      expect(result.success && result.data).toBeNull();
    }
  });

  it("rechaza letras y símbolos, y un «+» que no esté al principio", () => {
    for (const value of ["351 abc 4567", "351#1234567", "351+1234567", "++5493511234567"]) {
      expect(parse(value).success).toBe(false);
    }
  });

  it("rechaza con muy pocos o demasiados números", () => {
    expect(parse("1234567").success).toBe(false); // 7
    expect(parse("12345678").success).toBe(true); // 8
    expect(parse("123456789012345").success).toBe(true); // 15
    expect(parse("1234567890123456").success).toBe(false); // 16
  });

  it("rechaza un texto más largo que el máximo del padrón", () => {
    expect(parse(`${"1 ".repeat(21)}`.trim()).success).toBe(false);
  });

  it("rechaza lo que no es texto", () => {
    for (const value of [null, undefined, 3511234567]) expect(parse(value).success).toBe(false);
  });

  it("el mensaje de error dice qué está mal, sin repetir el valor", () => {
    const result = parse("351 abc 4567");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).not.toContain("abc");
      expect(result.error.issues[0]?.message).toContain("números");
    }
  });
});
