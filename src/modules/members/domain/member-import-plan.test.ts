import { describe, expect, it } from "vitest";
import type { MemberCsvRow } from "./member-csv";
import { planMemberImport, type ExistingMemberView } from "./member-import-plan";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function row(n: number, overrides: Partial<MemberCsvRow> = {}): MemberCsvRow {
  return {
    line: n + 1,
    uuid: uuid(n),
    fullName: `Persona ${n}`,
    phone: null,
    email: null,
    ...overrides,
  };
}

function member(n: number, overrides: Partial<ExistingMemberView> = {}): ExistingMemberView {
  return {
    id: `id-${n}`,
    churchUuid: uuid(n),
    fullName: `Persona ${n}`,
    phone: null,
    email: null,
    phoneIsManual: false,
    emailIsManual: false,
    isActive: true,
    hasInterviews: false,
    ...overrides,
  };
}

function plan(
  rows: MemberCsvRow[],
  existing: ExistingMemberView[],
  extra: { present?: string[]; totalRows?: number } = {},
) {
  return planMemberImport({
    rows,
    presentUuids: new Set(extra.present ?? rows.map((r) => r.uuid)),
    totalRows: extra.totalRows ?? rows.length,
    existing,
  });
}

describe("altas y sin cambios", () => {
  it("crea los que no existen", () => {
    const result = plan([row(1, { phone: "111", email: "a@example.com" }), row(2)], []);
    expect(result.creates).toEqual([
      { churchUuid: uuid(1), fullName: "Persona 1", phone: "111", email: "a@example.com" },
      { churchUuid: uuid(2), fullName: "Persona 2", phone: null, email: null },
    ]);
    expect(result.summary).toMatchObject({ created: 2, unchanged: 0, deleted: 0, archived: 0 });
  });

  it("lo idéntico no genera cambios pero cuenta como presente", () => {
    const result = plan(
      [row(1, { phone: "111", email: "a@example.com" })],
      [member(1, { phone: "111", email: "a@example.com" })],
    );
    expect(result.updates).toEqual([]);
    expect(result.presentIds).toEqual(["id-1"]);
    expect(result.summary).toMatchObject({ unchanged: 1, created: 0 });
  });

  it("cuenta las filas descartadas del archivo", () => {
    expect(plan([row(1)], [], { totalRows: 4 }).summary.skippedRows).toBe(3);
  });
});

describe("nombre y contactos (7.5 y 7.6)", () => {
  it("actualiza el nombre cuando cambia", () => {
    const result = plan([row(1, { fullName: "Ana Pérez" })], [member(1)]);
    expect(result.updates).toEqual([{ id: "id-1", fullName: "Ana Pérez" }]);
    expect(result.summary.nameChanges).toBe(1);
  });

  it("un contacto vacío en el listado nunca reemplaza al guardado", () => {
    const result = plan(
      [row(1)],
      [member(1, { phone: "111", email: "a@example.com", phoneIsManual: true })],
    );
    expect(result.updates).toEqual([]);
    expect(result.summary).toMatchObject({ unchanged: 1, contactConflicts: 0 });
  });

  it("si el miembro no tenía contacto, se guarda el del listado", () => {
    const result = plan([row(1, { phone: "111", email: "a@example.com" })], [member(1)]);
    expect(result.updates).toEqual([{ id: "id-1", phone: "111", email: "a@example.com" }]);
    expect(result.summary).toMatchObject({ phoneChanges: 1, emailChanges: 1 });
  });

  it("un contacto distinto y no manual se actualiza", () => {
    const result = plan(
      [row(1, { phone: "222", email: "nuevo@example.com" })],
      [member(1, { phone: "111", email: "viejo@example.com" })],
    );
    expect(result.updates).toEqual([{ id: "id-1", phone: "222", email: "nuevo@example.com" }]);
  });

  it("un contacto distinto y cargado a mano NO se pisa y se cuenta como conflicto", () => {
    const existing = member(1, {
      phone: "111",
      email: "mio@example.com",
      phoneIsManual: true,
      emailIsManual: true,
    });
    const result = plan([row(1, { phone: "222", email: "otro@example.com" })], [existing]);
    expect(result.updates).toEqual([]);
    expect(result.summary).toMatchObject({
      contactConflicts: 2,
      phoneChanges: 0,
      emailChanges: 0,
      unchanged: 1,
    });
  });

  it("si el listado trae el mismo contacto que el cargado a mano, no hay conflicto", () => {
    const existing = member(1, {
      phone: "111",
      email: "mio@example.com",
      phoneIsManual: true,
      emailIsManual: true,
    });
    const result = plan([row(1, { phone: "111", email: "MIO@example.com" })], [existing]);
    expect(result.summary).toMatchObject({ contactConflicts: 0, unchanged: 1 });
  });

  it("el mismo teléfono con otro formato no es un cambio", () => {
    const result = plan(
      [row(1, { phone: "+5493510000001" })],
      [member(1, { phone: "+54 9 351 000-0001" })],
    );
    expect(result.summary).toMatchObject({ phoneChanges: 0, unchanged: 1 });
  });

  it("un teléfono sin dígitos solo se considera igual si el texto es idéntico", () => {
    expect(
      plan([row(1, { phone: "sin dato" })], [member(1, { phone: "otro texto" })]).summary
        .phoneChanges,
    ).toBe(1);
    expect(
      plan([row(1, { phone: "sin dato" })], [member(1, { phone: "sin dato" })]).summary
        .phoneChanges,
    ).toBe(0);
  });

  it("el teléfono y el correo se deciden por separado", () => {
    const existing = member(1, { phone: "111", email: "viejo@example.com", phoneIsManual: true });
    const result = plan([row(1, { phone: "222", email: "nuevo@example.com" })], [existing]);
    expect(result.updates).toEqual([{ id: "id-1", email: "nuevo@example.com" }]);
    expect(result.summary).toMatchObject({ contactConflicts: 1, emailChanges: 1, phoneChanges: 0 });
  });
});

describe("reaparece alguien que estaba como historial", () => {
  it("se reactiva y recupera los contactos del listado", () => {
    const archived = member(1, { isActive: false, hasInterviews: true });
    const result = plan([row(1, { phone: "111" })], [archived]);
    expect(result.updates).toEqual([{ id: "id-1", phone: "111", reactivate: true }]);
    expect(result.summary).toMatchObject({ reactivated: 1, phoneChanges: 1 });
  });
});

describe("bajas: quien ya no figura se mudó", () => {
  it("sin entrevistas se borra, esté activo o no", () => {
    const result = plan([row(1)], [member(1), member(2), member(3, { isActive: false })]);
    expect(result.deleteIds).toEqual(["id-2", "id-3"]);
    expect(result.summary).toMatchObject({ deleted: 2, archived: 0 });
  });

  it("con entrevistas queda como historial (se archiva), no se borra", () => {
    const result = plan([row(1)], [member(1), member(2, { hasInterviews: true, phone: "111" })]);
    expect(result.deleteIds).toEqual([]);
    expect(result.archiveIds).toEqual(["id-2"]);
    expect(result.summary).toMatchObject({ deleted: 0, archived: 1 });
  });

  it("uno que ya está archivado no vuelve a contarse", () => {
    const archived = member(2, { hasInterviews: true, isActive: false });
    expect(plan([row(1)], [member(1), archived]).summary.archived).toBe(0);
  });

  it("un inactivo con historial que todavía conserva contactos se vuelve a archivar para limpiarlos", () => {
    const leftover = member(2, { hasInterviews: true, isActive: false, email: "x@example.com" });
    expect(plan([row(1)], [member(1), leftover]).archiveIds).toEqual(["id-2"]);
  });

  it("quien figura en el archivo con una fila descartada NO se da de baja", () => {
    const result = plan([row(1)], [member(1), member(2)], {
      present: [uuid(1), uuid(2)],
      totalRows: 2,
    });
    expect(result.deleteIds).toEqual([]);
    expect(result.archiveIds).toEqual([]);
    expect(result.updates).toEqual([]);
  });
});

describe("salvaguarda contra un archivo incompleto", () => {
  const actives = (count: number) => Array.from({ length: count }, (_, i) => member(i + 1));
  const rowsFor = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => row(from + i));

  it("pocos faltantes no la activan, aunque sean un porcentaje alto de una base chica", () => {
    expect(plan(rowsFor(1, 4), actives(9)).summary.largeRemoval).toBe(false); // faltan 5 de 9
    expect(plan(rowsFor(1, 95), actives(100)).summary.largeRemoval).toBe(false); // faltan 5 de 100
  });

  it("faltan al menos 10 pero no más del 20%: no se activa", () => {
    expect(plan(rowsFor(1, 90), actives(100)).summary.largeRemoval).toBe(false); // faltan 10 de 100 (10%)
    expect(plan(rowsFor(1, 80), actives(100)).summary.largeRemoval).toBe(false); // faltan 20 de 100: justo el 20%
  });

  it("faltan más del 20% y al menos 10: se activa", () => {
    expect(plan(rowsFor(1, 79), actives(100)).summary.largeRemoval).toBe(true);
    expect(plan(rowsFor(1, 38), actives(50)).summary.largeRemoval).toBe(true); // faltan 12 de 50 (24%)
    expect(plan(rowsFor(1, 100), actives(469)).summary.largeRemoval).toBe(true);
  });

  it("los inactivos no cuentan para el cálculo", () => {
    const existing = [
      ...actives(20),
      ...Array.from({ length: 50 }, (_, i) =>
        member(100 + i, { isActive: false, hasInterviews: true }),
      ),
    ];
    expect(plan(rowsFor(1, 20), existing).summary.largeRemoval).toBe(false);
  });
});
