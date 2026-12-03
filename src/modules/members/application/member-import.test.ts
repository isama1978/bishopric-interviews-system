import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { IMPORT_BATCH_SIZE } from "@/shared/constants/import.constants";
import { createAesGcmCipher } from "@/shared/crypto/aes-gcm-cipher";
import { DecryptionFailedError } from "@/shared/crypto/decryption-failed.error";
import { createFixedClock } from "@/shared/time/fixed-clock";
import {
  applyMemberImport,
  previewMemberImport,
  type MemberImportDeps,
  type MemberImportStore,
  type MemberUpdateRecord,
  type NewMemberRecord,
  type StoredMember,
} from "./member-import";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const HEADER = "uuid,fullName,phone,email";
const csv = (...lines: string[]) => [HEADER, ...lines].join("\n") + "\n";
const newKey = () => randomBytes(32).toString("base64");

type Saved = StoredMember & { fullNameSearch: string; lastSyncedAt: Date | null };

/** Base en memoria que respeta las reglas de la real: uuid único y no se borra a quien tiene entrevistas. */
class FakeStore implements MemberImportStore {
  members = new Map<string, Saved>();
  calls = {
    createMany: [] as number[],
    updateMany: [] as number[],
    archiveMany: [] as number[],
    deleteMany: [] as number[],
    markSynced: [] as number[],
  };
  private nextId = 1;

  async listAll(): Promise<StoredMember[]> {
    return [...this.members.values()].map(
      ({ fullNameSearch: _s, lastSyncedAt: _l, ...member }) => ({ ...member }),
    );
  }

  async createMany(batch: NewMemberRecord[]): Promise<void> {
    this.calls.createMany.push(batch.length);
    for (const record of batch) {
      if ([...this.members.values()].some((m) => m.churchUuid === record.churchUuid))
        throw new Error("uuid duplicado");
      const id = `id-${this.nextId++}`;
      this.members.set(id, {
        id,
        churchUuid: record.churchUuid,
        fullName: record.fullName,
        fullNameSearch: record.fullNameSearch,
        phoneEnc: record.phoneEnc,
        emailEnc: record.emailEnc,
        phoneIsManual: false,
        emailIsManual: false,
        isActive: true,
        hasInterviews: false,
        lastSyncedAt: record.lastSyncedAt,
      });
    }
  }

  async updateMany(batch: MemberUpdateRecord[]): Promise<void> {
    this.calls.updateMany.push(batch.length);
    for (const { id, ...changes } of batch) {
      const current = this.members.get(id);
      if (!current) throw new Error("miembro inexistente");
      this.members.set(id, { ...current, ...changes });
    }
  }

  async archiveMany(ids: string[]): Promise<void> {
    this.calls.archiveMany.push(ids.length);
    for (const id of ids) {
      const current = this.members.get(id);
      if (current)
        this.members.set(id, {
          ...current,
          isActive: false,
          phoneEnc: null,
          emailEnc: null,
          phoneIsManual: false,
          emailIsManual: false,
        });
    }
  }

  async deleteMany(ids: string[]): Promise<void> {
    this.calls.deleteMany.push(ids.length);
    for (const id of ids) {
      if (this.members.get(id)?.hasInterviews) throw new Error("tiene entrevistas");
      this.members.delete(id);
    }
  }

  async markSynced(ids: string[], at: Date): Promise<void> {
    this.calls.markSynced.push(ids.length);
    for (const id of ids) {
      const current = this.members.get(id);
      if (current) this.members.set(id, { ...current, lastSyncedAt: at });
    }
  }

  get writes(): number {
    return Object.values(this.calls).reduce((total, list) => total + list.length, 0);
  }
}

function setup() {
  const store = new FakeStore();
  const cipher = createAesGcmCipher(newKey());
  const clock = createFixedClock("2026-11-24T22:00:00Z");
  const deps: MemberImportDeps = { store, cipher, clock };

  /** Agrega un miembro ya guardado, con los contactos cifrados como en la base real. */
  function seed(
    n: number,
    o: {
      name?: string;
      phone?: string | null;
      email?: string | null;
      phoneManual?: boolean;
      emailManual?: boolean;
      active?: boolean;
      interviews?: boolean;
    } = {},
  ): string {
    const id = `seed-${n}`;
    const name = o.name ?? `Persona ${n}`;
    store.members.set(id, {
      id,
      churchUuid: uuid(n),
      fullName: name,
      fullNameSearch: name.toLowerCase(),
      phoneEnc: o.phone ? cipher.encrypt(o.phone) : null,
      emailEnc: o.email ? cipher.encrypt(o.email) : null,
      phoneIsManual: o.phoneManual ?? false,
      emailIsManual: o.emailManual ?? false,
      isActive: o.active ?? true,
      hasInterviews: o.interviews ?? false,
      lastSyncedAt: null,
    });
    return id;
  }
  const byUuid = (n: number) => [...store.members.values()].find((m) => m.churchUuid === uuid(n));
  const phoneOf = (n: number) => {
    const m = byUuid(n);
    return m?.phoneEnc ? cipher.decrypt(m.phoneEnc) : null;
  };
  const emailOf = (n: number) => {
    const m = byUuid(n);
    return m?.emailEnc ? cipher.decrypt(m.emailEnc) : null;
  };
  return { store, cipher, clock, deps, seed, byUuid, phoneOf, emailOf };
}

describe("importación: primera carga", () => {
  it("crea los miembros con los contactos cifrados y el nombre de búsqueda normalizado", async () => {
    const { deps, store, byUuid, phoneOf, emailOf } = setup();
    const result = await applyMemberImport(
      deps,
      csv(
        `${uuid(1)},María-José Muñoz,+54 9 351 000-0001,ana@example.com`,
        `${uuid(2)},Luis Gómez,,`,
      ),
    );
    expect(result.status).toBe("APPLIED");
    expect(store.members.size).toBe(2);
    expect(byUuid(1)).toMatchObject({
      fullName: "María-José Muñoz",
      fullNameSearch: "maria jose munoz",
      isActive: true,
      phoneIsManual: false,
    });
    expect(byUuid(1)?.lastSyncedAt).toEqual(new Date("2026-11-24T22:00:00Z"));
    expect(phoneOf(1)).toBe("+54 9 351 000-0001");
    expect(emailOf(1)).toBe("ana@example.com");
    expect(byUuid(2)).toMatchObject({ phoneEnc: null, emailEnc: null });
    const dump = JSON.stringify([...store.members.values()]);
    expect(dump).not.toContain("000-0001");
    expect(dump).not.toContain("ana@example.com");
  });

  it("es idempotente: repetir el mismo archivo no cambia nada ni escribe de más", async () => {
    const { deps, store } = setup();
    const content = csv(`${uuid(1)},Ana Pérez,111,ana@example.com`, `${uuid(2)},Luis Gómez,,`);
    await applyMemberImport(deps, content);
    const writesAfterFirst = store.writes;
    const second = await applyMemberImport(deps, content);
    expect(second).toMatchObject({
      status: "APPLIED",
      summary: { created: 0, unchanged: 2, deleted: 0, archived: 0 },
    });
    expect(store.calls.createMany).toHaveLength(1);
    expect(store.calls.updateMany).toHaveLength(0);
    expect(store.writes).toBe(writesAfterFirst + 1); // solo la marca de sincronización
  });
});

describe("importación: cambios y contactos", () => {
  it("actualiza el nombre y completa contactos que faltaban", async () => {
    const { deps, seed, byUuid, phoneOf } = setup();
    seed(1);
    await applyMemberImport(deps, csv(`${uuid(1)},Ana Pérez,111,`));
    expect(byUuid(1)).toMatchObject({ fullName: "Ana Pérez", fullNameSearch: "ana perez" });
    expect(phoneOf(1)).toBe("111");
  });

  it("no pisa un contacto cargado a mano y lo cuenta como conflicto, sin mostrar el dato", async () => {
    const { deps, seed, phoneOf } = setup();
    seed(1, { phone: "111", phoneManual: true });
    const result = await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,999,`));
    expect(phoneOf(1)).toBe("111");
    expect(result).toMatchObject({ status: "APPLIED", summary: { contactConflicts: 1 } });
    expect(JSON.stringify(result)).not.toContain("999");
    expect(JSON.stringify(result)).not.toContain("111");
  });

  it("un contacto distinto y no manual se actualiza, y la marca de «a mano» queda en falso", async () => {
    const { deps, seed, phoneOf, byUuid } = setup();
    seed(1, { phone: "111" });
    await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,222,`));
    expect(phoneOf(1)).toBe("222");
    expect(byUuid(1)?.phoneIsManual).toBe(false);
  });

  it("un contacto vacío en el listado no borra el guardado", async () => {
    const { deps, seed, phoneOf, emailOf } = setup();
    seed(1, { phone: "111", email: "a@example.com" });
    await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,,`));
    expect(phoneOf(1)).toBe("111");
    expect(emailOf(1)).toBe("a@example.com");
  });

  it("reactiva a quien estaba como historial y vuelve a figurar", async () => {
    const { deps, seed, byUuid, phoneOf } = setup();
    seed(1, { active: false, interviews: true });
    await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,111,`));
    expect(byUuid(1)?.isActive).toBe(true);
    expect(phoneOf(1)).toBe("111");
  });
});

describe("importación: quien ya no figura", () => {
  it("se borra si no tiene entrevistas y queda como historial sin contactos si las tiene", async () => {
    const { deps, seed, byUuid, store } = setup();
    seed(1);
    seed(2, { phone: "222", email: "dos@example.com" });
    seed(3, { phone: "333", email: "tres@example.com", phoneManual: true, interviews: true });
    const result = await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,,`));
    expect(result).toMatchObject({ status: "APPLIED", summary: { deleted: 1, archived: 1 } });
    expect(byUuid(2)).toBeUndefined();
    expect(store.members.size).toBe(2);
    expect(byUuid(3)).toMatchObject({
      isActive: false,
      phoneEnc: null,
      emailEnc: null,
      phoneIsManual: false,
      hasInterviews: true,
    });
  });

  it("no da de baja a quien figura en el archivo con una fila descartada por otro error", async () => {
    const { deps, seed, byUuid } = setup();
    seed(1);
    seed(2);
    const result = await applyMemberImport(
      deps,
      csv(`${uuid(1)},Persona 1,,`, `${uuid(2)},Persona 2,,correo-malo`),
    );
    expect(result).toMatchObject({
      status: "APPLIED",
      summary: { deleted: 0, archived: 0, skippedRows: 1 },
    });
    expect(byUuid(2)?.isActive).toBe(true);
  });
});

describe("importación: archivos que no se aceptan", () => {
  it("un archivo ilegible se rechaza sin tocar la base (nadie se da de baja)", async () => {
    const { deps, seed, store } = setup();
    seed(1);
    seed(2);
    for (const content of ["", "uuid,fullName\n", `${HEADER}\n${uuid(1)},"sin cerrar,,\n`]) {
      expect(await applyMemberImport(deps, content), content).toMatchObject({
        status: "REJECTED",
        reason: "FILE_BLOCKED",
      });
    }
    expect(store.writes).toBe(0);
    expect(store.members.size).toBe(2);
  });

  it("un archivo sin ninguna fila válida se rechaza sin tocar la base", async () => {
    const { deps, seed, store } = setup();
    seed(1);
    const result = await applyMemberImport(deps, csv(`no-es-uuid,Ana,,`, `${uuid(2)},,,`));
    expect(result).toMatchObject({ status: "REJECTED", reason: "NO_VALID_ROWS" });
    expect(store.writes).toBe(0);
    expect(store.members.size).toBe(1);
  });

  it("un encabezado sin filas tampoco borra a nadie", async () => {
    const { deps, seed, store } = setup();
    seed(1);
    expect(await applyMemberImport(deps, `${HEADER}\n`)).toMatchObject({
      status: "REJECTED",
      reason: "NO_VALID_ROWS",
    });
    expect(store.members.size).toBe(1);
  });

  it("si no se puede descifrar lo guardado (clave distinta), la importación se corta sin escribir", async () => {
    const { deps, store } = setup();
    const otherCipher = createAesGcmCipher(newKey());
    store.members.set("x", {
      id: "x",
      churchUuid: uuid(1),
      fullName: "Persona 1",
      fullNameSearch: "persona 1",
      phoneEnc: otherCipher.encrypt("111"),
      emailEnc: null,
      phoneIsManual: true,
      emailIsManual: false,
      isActive: true,
      hasInterviews: false,
      lastSyncedAt: null,
    });
    await expect(applyMemberImport(deps, csv(`${uuid(1)},Persona 1,222,`))).rejects.toBeInstanceOf(
      DecryptionFailedError,
    );
    expect(store.writes).toBe(0);
  });
});

describe("importación: archivo incompleto (bajas masivas)", () => {
  function withMembers(total: number) {
    const ctx = setup();
    for (let n = 1; n <= total; n += 1) ctx.seed(n);
    const rows = (upTo: number) =>
      csv(...Array.from({ length: upTo }, (_, i) => `${uuid(i + 1)},Persona ${i + 1},,`));
    return { ...ctx, rows };
  }

  it("si faltan muchos activos pide confirmación y no borra nada", async () => {
    const { deps, store, rows } = withMembers(100);
    const result = await applyMemberImport(deps, rows(50));
    expect(result).toMatchObject({
      status: "NEEDS_CONFIRMATION",
      summary: { deleted: 50, largeRemoval: true },
    });
    expect(store.writes).toBe(0);
    expect(store.members.size).toBe(100);
  });

  it("con la confirmación aplica el borrado", async () => {
    const { deps, store, rows } = withMembers(100);
    const result = await applyMemberImport(deps, rows(50), { confirmLargeRemoval: true });
    expect(result.status).toBe("APPLIED");
    expect(store.members.size).toBe(50);
  });

  it("unas pocas bajas no piden confirmación", async () => {
    const { deps, store, rows } = withMembers(100);
    expect((await applyMemberImport(deps, rows(97))).status).toBe("APPLIED");
    expect(store.members.size).toBe(97);
  });
});

describe("vista previa", () => {
  it("informa lo que haría sin escribir nada", async () => {
    const { deps, seed, store } = setup();
    seed(1);
    seed(2);
    const preview = await previewMemberImport(
      deps,
      csv(`${uuid(1)},Nombre nuevo,,`, `${uuid(3)},Nueva Persona,,`, `x,y,,`),
    );
    expect(preview).toMatchObject({
      status: "READY",
      summary: { created: 1, nameChanges: 1, deleted: 1, skippedRows: 1 },
    });
    if (preview.status === "READY") expect(preview.issues).toHaveLength(1);
    expect(store.writes).toBe(0);
  });

  it("rechaza archivos inválidos igual que la importación", async () => {
    const { deps } = setup();
    expect(await previewMemberImport(deps, "")).toMatchObject({
      status: "REJECTED",
      reason: "FILE_BLOCKED",
    });
  });
});

describe("importación: tamaño real y lotes", () => {
  it("469 miembros se escriben en lotes de 100 como máximo", async () => {
    const { deps, store } = setup();
    const lines = Array.from(
      { length: 469 },
      (_, i) =>
        `${uuid(i + 1)},Persona ${i + 1},${i % 100 < 42 ? `351${String(i).padStart(7, "0")}` : ""},`,
    );
    const started = Date.now();
    const result = await applyMemberImport(deps, csv(...lines));
    expect(Date.now() - started).toBeLessThan(3000);
    expect(result).toMatchObject({ status: "APPLIED", summary: { created: 469, skippedRows: 0 } });
    expect(store.members.size).toBe(469);
    expect(store.calls.createMany).toEqual([100, 100, 100, 100, 69]);
    expect(Math.max(...store.calls.createMany)).toBeLessThanOrEqual(IMPORT_BATCH_SIZE);
  });

  it("si la importación se corta a la mitad, repetirla completa lo que faltó", async () => {
    const { deps, store } = setup();
    const content = csv(
      ...Array.from({ length: 250 }, (_, i) => `${uuid(i + 1)},Persona ${i + 1},,`),
    );
    const originalCreate = store.createMany.bind(store);
    let failures = 0;
    store.createMany = async (batch) => {
      if (store.calls.createMany.length === 1 && failures === 0) {
        failures += 1;
        throw new Error("se cortó la conexión");
      }
      return originalCreate(batch);
    };
    await expect(applyMemberImport(deps, content)).rejects.toThrow("se cortó la conexión");
    expect(store.members.size).toBe(100); // el primer lote quedó guardado
    const retry = await applyMemberImport(deps, content);
    expect(retry).toMatchObject({ status: "APPLIED", summary: { created: 150, unchanged: 100 } });
    expect(store.members.size).toBe(250);
  });
});
