import { describe, expect, it } from "vitest";
import { createStaffLinkReport } from "./staff-link-report";
import type { IssueLinkResult } from "./staff-tokens";

const context = { username: "secretario", baseUrl: "http://localhost:3000" };
const TOKEN = "Zq9kLm2PvX7nR4tYb8WcJ5hGd3FsA6eU1oIiHxBxKyM";
const issuedResult = (purpose: "ACTIVATION" | "PASSWORD_RESET"): IssueLinkResult => ({
  status: "ISSUED",
  token: TOKEN,
  purpose,
  expiresAt: new Date("2026-11-27T15:00:00Z"),
  user: { id: "u1", username: "secretario", displayName: "Secretario" },
});

describe("texto del comando auth:activation-link", () => {
  it("muestra el enlace completo una sola vez, el vencimiento en hora de Córdoba y las advertencias", () => {
    const report = createStaffLinkReport(issuedResult("ACTIVATION"), context);
    expect(report.ok).toBe(true);
    expect(report.text).toContain("Enlace de activación para «secretario» (Secretario)");
    expect(report.text).toContain(`http://localhost:3000/activar/${TOKEN}`);
    expect(report.text.split(TOKEN).length - 1).toBe(1);
    expect(report.text).toContain("27/11/2026 12:00"); // 15:00 UTC = 12:00 en Córdoba
    expect(report.text).toContain("una sola vez");
    expect(report.text).toContain("no se vuelve a mostrar");
  });

  it("el de restablecimiento usa su ruta y avisa que se cierran las sesiones", () => {
    const report = createStaffLinkReport(issuedResult("PASSWORD_RESET"), {
      ...context,
      baseUrl: "https://agenda.example.com",
    });
    expect(report.text).toContain("restablecimiento de contraseña");
    expect(report.text).toContain("https://agenda.example.com/restablecer/");
    expect(report.text).toContain("se cierran todas las sesiones");
  });

  it("usuario inexistente o dado de baja: explica qué hacer y marca error", () => {
    const missing = createStaffLinkReport({ status: "USER_NOT_FOUND" }, context);
    expect(missing).toMatchObject({ ok: false });
    expect(missing.text).toContain("npm run db:seed");
    expect(createStaffLinkReport({ status: "USER_INACTIVE" }, context)).toMatchObject({
      ok: false,
    });
  });
});
