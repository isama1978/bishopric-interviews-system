import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MAX_IMPORT_FILE_BYTES, MAX_LISTED_PROBLEMS } from "@/shared/constants/import.constants";
import { createAesGcmCipher } from "@/shared/crypto/aes-gcm-cipher";
import { messages } from "@/shared/messages/messages.es";
import { createFixedClock } from "@/shared/time/fixed-clock";
import type { MemberCsvIssue } from "../domain/member-csv";
import type { MemberImportSummary } from "../domain/member-import-plan";
import type { MemberImportDeps, StoredMember } from "./member-import";
import {
  applyImportFromUpload,
  describeProblems,
  describeSummary,
  previewImportFromUpload,
  readImportUpload,
} from "./member-import-screen";

const text = messages.memberImport;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const HEADER = "uuid,fullName,phone,email";
const csv = (...lines: string[]) => [HEADER, ...lines].join("\n") + "\n";
// El cast evita que el tipado de `Uint8Array` (que cambió entre versiones de TypeScript) rompa la compilación.
const file = (content: string | Uint8Array, name = "padron.csv") =>
  new File([content as BlobPart], name, { type: "text/csv" });

const cipher = createAesGcmCipher(randomBytes(32).toString("base64"));

function setup(existing: StoredMember[] = []) {
  const calls = { writes: 0, deleted: 0 };
  const deps: MemberImportDeps = {
    cipher,
    clock: createFixedClock("2026-11-24T22:00:00Z"),
    store: {
      listAll: async () => existing,
      createMany: async () => void (calls.writes += 1),
      updateMany: async () => void (calls.writes += 1),
      archiveMany: async () => void (calls.writes += 1),
      deleteMany: async (ids) => void ((calls.writes += 1), (calls.deleted += ids.length)),
      markSynced: async () => void (calls.writes += 1),
    },
  };
  return { deps, calls };
}

const stored = (n: number, overrides: Partial<StoredMember> = {}): StoredMember => ({
  id: `id-${n}`,
  churchUuid: uuid(n),
  fullName: `Persona ${n}`,
  phoneEnc: null,
  emailEnc: null,
  phoneIsManual: false,
  emailIsManual: false,
  isActive: true,
  hasInterviews: false,
  ...overrides,
});

describe("readImportUpload", () => {
  it("sin archivo elegido (nada, texto o un campo vacío del navegador)", async () => {
    for (const upload of [null, undefined, "padron.csv", new File([], "")]) {
      expect(await readImportUpload(upload)).toEqual({ ok: false, message: text.noFile });
    }
  });

  it("exige extensión .csv, sin importar mayúsculas", async () => {
    expect(await readImportUpload(file("a", "padron.xlsx"))).toEqual({
      ok: false,
      message: text.notCsv,
    });
    expect(await readImportUpload(file("a", "padron.csv.txt"))).toEqual({
      ok: false,
      message: text.notCsv,
    });
    expect(await readImportUpload(file("a,b\n", "PADRON.CSV"))).toMatchObject({ ok: true });
  });

  it("rechaza un archivo vacío y uno demasiado grande", async () => {
    expect(await readImportUpload(file(""))).toEqual({ ok: false, message: text.emptyFile });
    const huge = file(new Uint8Array(MAX_IMPORT_FILE_BYTES + 1).fill(97));
    expect(await readImportUpload(huge)).toEqual({ ok: false, message: text.fileTooLarge(1000) });
  });

  it("rechaza un archivo que no está en UTF-8 (Excel de Windows) para no estropear la ñ", async () => {
    const latin1 = new Uint8Array([0x4d, 0x75, 0xf1, 0x6f, 0x7a]); // «Muñoz» en Windows-1252
    expect(await readImportUpload(file(latin1))).toEqual({ ok: false, message: text.notUtf8 });
  });

  it("lee bien un UTF-8 con acentos, con o sin marca BOM", async () => {
    const plain = await readImportUpload(file("Muñoz, Ánge\n"));
    expect(plain).toEqual({ ok: true, content: "Muñoz, Ánge\n" });
    const withBom = await readImportUpload(file("\uFEFFuuid,fullName\n"));
    expect(withBom).toMatchObject({ ok: true });
  });
});

describe("describeSummary", () => {
  const summary: MemberImportSummary = {
    totalRows: 469,
    skippedRows: 0,
    created: 12,
    nameChanges: 3,
    phoneChanges: 0,
    emailChanges: 2,
    contactConflicts: 0,
    reactivated: 0,
    unchanged: 452,
    deleted: 0,
    archived: 2,
    largeRemoval: false,
  };

  it("muestra el total y solo los datos que no son cero, en orden", () => {
    expect(describeSummary(summary)).toEqual([
      "Filas con datos en el archivo: 469",
      "Miembros nuevos: 12",
      "Nombres que se actualizan: 3",
      "Correos que se agregan o actualizan: 2",
      "Miembros que ya no figuran y quedan solo como historial de entrevistas: 2",
      "Sin cambios: 452",
    ]);
  });

  it("con todo en cero solo queda el total", () => {
    const zero = {
      ...summary,
      totalRows: 0,
      created: 0,
      nameChanges: 0,
      emailChanges: 0,
      archived: 0,
      unchanged: 0,
    };
    expect(describeSummary(zero)).toEqual(["Filas con datos en el archivo: 0"]);
  });
});

describe("describeProblems", () => {
  it("nombra la línea y la columna en castellano; los del archivo van sin línea", () => {
    const issues: MemberCsvIssue[] = [
      { line: null, column: null, message: "Faltan columnas obligatorias: phone." },
      { line: 5, column: "email", message: text.invalidEmail },
      { line: 7, column: null, message: text.wrongColumnCount(4, 5) },
      { line: 9, column: "uuid", message: messages.validation.invalidUuid },
    ];
    expect(describeProblems(issues)).toEqual([
      "Faltan columnas obligatorias: phone.",
      "Línea 5 (correo): El correo no es válido.",
      "Línea 7: La fila tiene 5 columnas y se esperaban 4.",
      "Línea 9 (identificador): El identificador del listado no es válido.",
    ]);
  });

  it("muestra hasta el máximo y resume el resto con un conteo", () => {
    const issues: MemberCsvIssue[] = Array.from({ length: MAX_LISTED_PROBLEMS + 12 }, (_, i) => ({
      line: i + 2,
      column: "email",
      message: text.invalidEmail,
    }));
    const lines = describeProblems(issues);
    expect(lines).toHaveLength(MAX_LISTED_PROBLEMS + 1);
    expect(lines.at(-1)).toBe("Y 12 problemas más.");
  });
});

describe("paso 1: vista previa", () => {
  it("muestra el resumen y los problemas sin escribir nada", async () => {
    const { deps, calls } = setup();
    const state = await previewImportFromUpload(
      deps,
      file(
        csv(
          `${uuid(1)},Ana Pérez,,ana@example.com`,
          `${uuid(2)},Luis Gómez,,`,
          `${uuid(3)},Marta Díaz,,`,
          `${uuid(4)},Pedro Ruiz,,correo-malo`,
        ),
      ),
    );
    expect(state).toEqual({
      kind: "preview",
      summaryLines: [
        "Filas con datos en el archivo: 4",
        "Miembros nuevos: 3",
        "Filas del archivo que no se importan: 1",
      ],
      problems: ["Línea 5 (correo): El correo no es válido."],
      hasChanges: true,
      largeRemovalWarning: null,
    });
    expect(calls.writes).toBe(0);
  });

  it("avisa cuando no hay nada para importar", async () => {
    const { deps } = setup([stored(1, { phoneEnc: cipher.encrypt("111") })]);
    const state = await previewImportFromUpload(deps, file(csv(`${uuid(1)},Persona 1,111,`)));
    expect(state).toMatchObject({ kind: "preview", hasChanges: false });
  });

  it("si faltan muchos miembros activos, incluye la advertencia con la cantidad", async () => {
    const existing = Array.from({ length: 100 }, (_, i) => stored(i + 1));
    const { deps, calls } = setup(existing);
    const state = await previewImportFromUpload(deps, file(csv(`${uuid(1)},Persona 1,,`)));
    expect(state).toMatchObject({
      kind: "preview",
      largeRemovalWarning: text.largeRemovalWarning(99),
    });
    expect(calls.writes).toBe(0);
  });

  it("un archivo que no se puede leer o sin filas válidas se rechaza explicando por qué", async () => {
    const { deps } = setup([stored(1)]);
    const unreadable = await previewImportFromUpload(deps, file("uuid,fullName\n"));
    expect(unreadable).toEqual({
      kind: "rejected",
      title: text.rejectedUnreadable,
      problems: [text.missingColumns(["phone", "email"])],
    });
    const noRows = await previewImportFromUpload(deps, file(csv(`xxx,Ana,,`)));
    expect(noRows).toMatchObject({ kind: "rejected", title: text.rejectedNoRows });
  });

  it("un archivo no aceptado (no es CSV, mal codificado) da un error simple", async () => {
    const { deps } = setup();
    expect(await previewImportFromUpload(deps, file("a", "padron.pdf"))).toEqual({
      kind: "error",
      message: text.notCsv,
    });
    expect(await previewImportFromUpload(deps, null)).toEqual({
      kind: "error",
      message: text.noFile,
    });
  });
});

describe("paso 2: confirmar", () => {
  it("importa y muestra el resumen final", async () => {
    const { deps, calls } = setup();
    const state = await applyImportFromUpload(
      deps,
      file(csv(`${uuid(1)},Ana Pérez,,`, `${uuid(2)},Luis Gómez,,`)),
    );
    expect(state).toEqual({
      kind: "done",
      title: text.done,
      summaryLines: ["Filas con datos en el archivo: 2", "Miembros nuevos: 2"],
      problems: [],
    });
    expect(calls.writes).toBeGreaterThan(0);
  });

  it("sin la confirmación aparte, una baja masiva no se aplica; con ella, sí", async () => {
    const existing = Array.from({ length: 100 }, (_, i) => stored(i + 1));
    const { deps, calls } = setup(existing);
    const content = csv(`${uuid(1)},Persona 1,,`);
    const blocked = await applyImportFromUpload(deps, file(content));
    expect(blocked).toMatchObject({
      kind: "needsConfirmation",
      largeRemovalWarning: text.largeRemovalWarning(99),
    });
    expect(calls.writes).toBe(0);
    const confirmed = await applyImportFromUpload(deps, file(content), {
      confirmLargeRemoval: true,
    });
    expect(confirmed).toMatchObject({ kind: "done" });
    expect(calls.deleted).toBe(99);
  });

  it("un archivo no aceptado o rechazado no escribe nada", async () => {
    const { deps, calls } = setup([stored(1)]);
    expect(await applyImportFromUpload(deps, file("a", "padron.txt"))).toMatchObject({
      kind: "error",
    });
    expect(await applyImportFromUpload(deps, file(""))).toMatchObject({ kind: "error" });
    expect(await applyImportFromUpload(deps, file("uuid,fullName\n"))).toMatchObject({
      kind: "rejected",
    });
    expect(calls.writes).toBe(0);
  });
});

describe("privacidad de lo que muestra la pantalla", () => {
  it("ningún estado incluye nombres, correos, teléfonos ni identificadores", async () => {
    const { deps } = setup([stored(9, { phoneEnc: cipher.encrypt("351-777-7777") })]);
    const content = csv(
      `${uuid(1)},Nombre Secreto,351-555-5555,secreto@example.com`,
      `${uuid(2)},Otro Nombre,,correo-malo-secreto`,
      `${uuid(1)},Nombre Repetido,,`,
    );
    const states = [
      await previewImportFromUpload(deps, file(content)),
      await applyImportFromUpload(deps, file(content), { confirmLargeRemoval: true }),
    ];
    const dump = JSON.stringify(states);
    for (const secret of [
      "Nombre Secreto",
      "Otro Nombre",
      "Nombre Repetido",
      "351-555-5555",
      "351-777-7777",
      "secreto@example.com",
      "correo-malo-secreto",
      uuid(1),
      uuid(2),
      uuid(9),
    ]) {
      expect(dump, secret).not.toContain(secret);
    }
  });
});
