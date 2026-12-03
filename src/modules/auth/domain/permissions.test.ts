import { describe, expect, it } from "vitest";
import { STAFF_ROLES, type StaffRole } from "@/shared/constants/roles.constants";
import { ForbiddenError, NotAuthenticatedError } from "@/shared/errors/access.errors";
import {
  assertCan,
  can,
  canManageRole,
  PERMISSIONS,
  permissionScope,
  type Actor,
  type Permission,
  type Scope,
} from "./permissions";

const { PRINCIPAL, SECRETARY, COUNSELOR } = STAFF_ROLES;
const actor = (role: StaffRole, staffUserId = `u-${role}`): Actor => ({ staffUserId, role });

/**
 * La matriz del documento técnico (sección 2), escrita otra vez a mano: si alguien cambia la política
 * sin querer, esta prueba falla y obliga a decidirlo a propósito. `-` = no puede.
 */
const EXPECTED: Record<Permission, Record<StaffRole, Scope | "-">> = {
  VIEW_INTERVIEWS: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "OWN" },
  VIEW_STATS: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "-" },
  CONFIGURE_SYSTEM: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "-" },
  SET_LEADER_LIMITS: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "OWN" },
  MANAGE_COUNSELORS: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "-" },
  REPLACE_SECRETARY: { PRINCIPAL: "ALL", SECRETARY: "-", COUNSELOR: "-" },
  REPLACE_PRINCIPAL: { PRINCIPAL: "-", SECRETARY: "ALL", COUNSELOR: "-" },
  IMPORT_MEMBERS: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "-" },
  EDIT_MEMBER_CONTACT: { PRINCIPAL: "ALL", SECRETARY: "ALL", COUNSELOR: "-" },
};

describe("matriz de permisos", () => {
  it("coincide exactamente con la tabla del documento, para cada rol y cada permiso", () => {
    for (const permission of Object.values(PERMISSIONS)) {
      for (const role of Object.values(STAFF_ROLES)) {
        const expected = EXPECTED[permission][role];
        expect(permissionScope(role, permission), `${role} / ${permission}`).toBe(
          expected === "-" ? null : expected,
        );
      }
    }
  });

  it("la tabla de la prueba cubre todos los permisos que existen", () => {
    expect(Object.keys(EXPECTED).sort()).toEqual(Object.values(PERMISSIONS).sort());
  });
});

describe("can", () => {
  it("el obispo y el secretario pueden importar el padrón y editar contactos; el consejero no", () => {
    for (const permission of [PERMISSIONS.IMPORT_MEMBERS, PERMISSIONS.EDIT_MEMBER_CONTACT]) {
      expect(can(actor(PRINCIPAL), permission)).toBe(true);
      expect(can(actor(SECRETARY), permission)).toBe(true);
      expect(can(actor(COUNSELOR), permission)).toBe(false);
    }
  });

  it("con alcance propio, el consejero solo puede sobre lo suyo", () => {
    const counselor = actor(COUNSELOR, "c1");
    expect(can(counselor, PERMISSIONS.VIEW_INTERVIEWS, { ownerStaffUserId: "c1" })).toBe(true);
    expect(can(counselor, PERMISSIONS.VIEW_INTERVIEWS, { ownerStaffUserId: "c2" })).toBe(false);
    expect(can(counselor, PERMISSIONS.SET_LEADER_LIMITS, { ownerStaffUserId: "c1" })).toBe(true);
    expect(can(counselor, PERMISSIONS.SET_LEADER_LIMITS, { ownerStaffUserId: "otro" })).toBe(false);
  });

  it("con alcance propio y sin indicar de quién es el recurso, no se concede", () => {
    expect(can(actor(COUNSELOR), PERMISSIONS.VIEW_INTERVIEWS)).toBe(false);
  });

  it("con alcance total no importa de quién es el recurso", () => {
    expect(
      can(actor(PRINCIPAL), PERMISSIONS.VIEW_INTERVIEWS, { ownerStaffUserId: "cualquiera" }),
    ).toBe(true);
    expect(can(actor(SECRETARY), PERMISSIONS.SET_LEADER_LIMITS)).toBe(true);
  });

  it("el consejero no puede ver estadísticas ni configurar nada", () => {
    const counselor = actor(COUNSELOR, "c1");
    for (const permission of [
      PERMISSIONS.VIEW_STATS,
      PERMISSIONS.CONFIGURE_SYSTEM,
      PERMISSIONS.MANAGE_COUNSELORS,
    ]) {
      expect(can(counselor, permission, { ownerStaffUserId: "c1" }), permission).toBe(false);
    }
  });
});

describe("quién puede cambiar a quién (8.12)", () => {
  it("solo el secretario cambia al obispo", () => {
    expect(canManageRole(actor(SECRETARY), PRINCIPAL)).toBe(true);
    expect(canManageRole(actor(PRINCIPAL), PRINCIPAL)).toBe(false);
    expect(canManageRole(actor(COUNSELOR), PRINCIPAL)).toBe(false);
  });

  it("solo el obispo cambia al secretario", () => {
    expect(canManageRole(actor(PRINCIPAL), SECRETARY)).toBe(true);
    expect(canManageRole(actor(SECRETARY), SECRETARY)).toBe(false);
    expect(canManageRole(actor(COUNSELOR), SECRETARY)).toBe(false);
  });

  it("el obispo y el secretario gestionan a los consejeros; los consejeros no", () => {
    expect(canManageRole(actor(PRINCIPAL), COUNSELOR)).toBe(true);
    expect(canManageRole(actor(SECRETARY), COUNSELOR)).toBe(true);
    expect(canManageRole(actor(COUNSELOR), COUNSELOR)).toBe(false);
  });
});

describe("assertCan", () => {
  it("sin sesión lanza «no autenticado»", () => {
    expect(() => assertCan(null, PERMISSIONS.IMPORT_MEMBERS)).toThrow(NotAuthenticatedError);
  });

  it("con sesión pero sin permiso lanza «prohibido»", () => {
    expect(() => assertCan(actor(COUNSELOR), PERMISSIONS.IMPORT_MEMBERS)).toThrow(ForbiddenError);
    expect(() =>
      assertCan(actor(COUNSELOR, "c1"), PERMISSIONS.VIEW_INTERVIEWS, { ownerStaffUserId: "c2" }),
    ).toThrow(ForbiddenError);
  });

  it("con permiso no lanza", () => {
    expect(() => assertCan(actor(SECRETARY), PERMISSIONS.IMPORT_MEMBERS)).not.toThrow();
  });

  it("estrecha el tipo: después de la guarda el usuario ya no es null", () => {
    const current: Actor | null = actor(PRINCIPAL);
    assertCan(current, PERMISSIONS.VIEW_STATS);
    expect(current.role).toBe(PRINCIPAL);
  });
});
