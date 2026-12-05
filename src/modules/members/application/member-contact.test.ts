import { describe, expect, it } from "vitest";
import type { TextCipher } from "@/shared/crypto/text-cipher";
import {
  getMemberPhoneView,
  updateMemberPhone,
  type MemberContactDeps,
  type MemberContactStore,
} from "./member-contact";

/** Cifrado de mentira, reversible: alcanza para comprobar que nunca se guarda el texto plano. */
const cipher: TextCipher = {
  encrypt: (plain) => `enc(${[...plain].reverse().join("")})`,
  decrypt: (payload) => [...payload.slice(4, -1)].reverse().join(""),
};

interface Row {
  id: string;
  fullName: string;
  phoneEnc: string | null;
  phoneIsManual: boolean;
  isActive: boolean;
}

function setup(rows: Row[]) {
  const store: MemberContactStore = {
    async find(id) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async setPhone(id, phoneEnc, isManual) {
      const row = rows.find((candidate) => candidate.id === id && candidate.isActive);
      if (!row) return false;
      row.phoneEnc = phoneEnc;
      row.phoneIsManual = isManual;
      return true;
    },
  };
  const deps: MemberContactDeps = { store, cipher };
  return { deps, rows };
}

const member = (over: Partial<Row> = {}): Row => ({
  id: "m1",
  fullName: "Juan Pérez",
  phoneEnc: null,
  phoneIsManual: false,
  isActive: true,
  ...over,
});

describe("updateMemberPhone", () => {
  it("guarda el teléfono cifrado y lo marca como cargado a mano", async () => {
    const { deps, rows } = setup([member()]);
    await expect(updateMemberPhone(deps, "m1", " +54 9 351 123-4567 ")).resolves.toEqual({
      status: "SAVED",
      phone: "+54 9 351 123-4567",
    });
    expect(rows[0]?.phoneEnc).toBe(cipher.encrypt("+54 9 351 123-4567"));
    expect(rows[0]?.phoneEnc).not.toContain("123-4567".replace("-", ""));
    expect(rows[0]?.phoneIsManual).toBe(true);
  });

  it("al dejarlo vacío borra el teléfono y la marca vuelve a falso", async () => {
    const { deps, rows } = setup([
      member({ phoneEnc: cipher.encrypt("3511234567"), phoneIsManual: true }),
    ]);
    await expect(updateMemberPhone(deps, "m1", "  ")).resolves.toEqual({
      status: "SAVED",
      phone: null,
    });
    expect(rows[0]?.phoneEnc).toBeNull();
    expect(rows[0]?.phoneIsManual).toBe(false);
  });

  it("un teléfono inválido no toca nada y explica qué está mal", async () => {
    const original = cipher.encrypt("3511234567");
    const { deps, rows } = setup([member({ phoneEnc: original })]);
    const result = await updateMemberPhone(deps, "m1", "abc");
    expect(result.status).toBe("INVALID");
    expect(result.status === "INVALID" && result.message).not.toBe("");
    expect(rows[0]?.phoneEnc).toBe(original);
  });

  it("si el miembro no existe o no está activo, no guarda nada", async () => {
    const { deps, rows } = setup([member({ id: "m2", isActive: false })]);
    await expect(updateMemberPhone(deps, "nadie", "3511234567")).resolves.toEqual({
      status: "NOT_FOUND",
    });
    await expect(updateMemberPhone(deps, "m2", "3511234567")).resolves.toEqual({
      status: "NOT_FOUND",
    });
    expect(rows[0]?.phoneEnc).toBeNull();
  });
});

describe("getMemberPhoneView", () => {
  it("descifra el teléfono", async () => {
    const { deps } = setup([member({ phoneEnc: cipher.encrypt("3511234567") })]);
    await expect(getMemberPhoneView(deps, "m1")).resolves.toEqual({
      id: "m1",
      fullName: "Juan Pérez",
      phone: "3511234567",
    });
  });

  it("sin teléfono da null", async () => {
    const { deps } = setup([member()]);
    await expect(getMemberPhoneView(deps, "m1")).resolves.toMatchObject({ phone: null });
  });

  it("si no existe o no está activo, da null", async () => {
    const { deps } = setup([member({ id: "m2", isActive: false })]);
    await expect(getMemberPhoneView(deps, "nadie")).resolves.toBeNull();
    await expect(getMemberPhoneView(deps, "m2")).resolves.toBeNull();
  });
});
