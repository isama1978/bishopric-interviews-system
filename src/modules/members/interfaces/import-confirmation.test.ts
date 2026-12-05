import { describe, expect, it } from "vitest";
import type { ImportScreenState } from "../application/member-import-screen";
import { canConfirmImport, removalWarningOf, type ConfirmInput } from "./import-confirmation";

const WARNING = "Advertencia de bajas.";

function preview(overrides: { hasChanges?: boolean; warning?: string | null } = {}) {
  return {
    kind: "preview",
    summaryLines: [],
    problems: [],
    hasChanges: overrides.hasChanges ?? true,
    largeRemovalWarning: overrides.warning === undefined ? null : overrides.warning,
  } satisfies ImportScreenState;
}

function input(state: ImportScreenState | null, extra: Partial<ConfirmInput> = {}): ConfirmInput {
  return { state, hasFile: true, acknowledged: false, pending: false, ...extra };
}

describe("canConfirmImport", () => {
  it("permite confirmar una vista previa con cambios y sin advertencia", () => {
    expect(canConfirmImport(input(preview()))).toBe(true);
  });

  it("no permite confirmar si el archivo no cambiaría nada", () => {
    expect(canConfirmImport(input(preview({ hasChanges: false })))).toBe(false);
  });

  it("con advertencia por bajas masivas exige el casillero tildado", () => {
    const state = preview({ warning: WARNING });
    expect(canConfirmImport(input(state))).toBe(false);
    expect(canConfirmImport(input(state, { acknowledged: true }))).toBe(true);
  });

  it("si el servidor pide confirmación aparte, también exige el casillero", () => {
    const state: ImportScreenState = {
      kind: "needsConfirmation",
      summaryLines: [],
      largeRemovalWarning: WARNING,
    };
    expect(canConfirmImport(input(state))).toBe(false);
    expect(canConfirmImport(input(state, { acknowledged: true }))).toBe(true);
  });

  it("no permite confirmar sin archivo ni mientras hay un envío en curso", () => {
    expect(canConfirmImport(input(preview(), { hasFile: false }))).toBe(false);
    expect(canConfirmImport(input(preview(), { pending: true }))).toBe(false);
  });

  it("no permite confirmar si todavía no se revisó nada o el resultado no es una vista previa", () => {
    const others: ImportScreenState[] = [
      { kind: "error", message: "x" },
      { kind: "rejected", title: "x", problems: [] },
      { kind: "done", title: "x", summaryLines: [], problems: [] },
    ];
    expect(canConfirmImport(input(null))).toBe(false);
    for (const state of others) {
      expect(canConfirmImport(input(state, { acknowledged: true }))).toBe(false);
    }
  });
});

describe("removalWarningOf", () => {
  it("devuelve la advertencia solo en la vista previa y en la confirmación aparte", () => {
    expect(removalWarningOf(preview({ warning: WARNING }))).toBe(WARNING);
    expect(removalWarningOf(preview())).toBeNull();
    expect(removalWarningOf(null)).toBeNull();
    expect(removalWarningOf({ kind: "error", message: "x" })).toBeNull();
  });
});
