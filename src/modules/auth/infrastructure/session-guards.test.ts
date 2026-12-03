import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STAFF_ROLES } from "@/shared/constants/roles.constants";
import { ForbiddenError, NotAuthenticatedError } from "@/shared/errors/access.errors";
import type { StaffAuth, SessionUser } from "../application/staff-auth";
import { PERMISSIONS } from "../domain/permissions";
import { getCurrentUser, requireActor } from "./current-actor";
import {
  clearSessionCookie,
  readSessionToken,
  sessionCookieName,
  setSessionCookie,
} from "./session-cookie";

const jar = { set: vi.fn(), delete: vi.fn(), get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar }));

beforeEach(() => {
  jar.set.mockReset();
  jar.delete.mockReset();
  jar.get.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("cookie de sesión", () => {
  const expiresAt = new Date("2026-11-25T23:00:00Z");

  it("en producción usa el prefijo __Host- y es segura, httpOnly y de todo el sitio", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieName()).toBe("__Host-session");
    await setSessionCookie("token-de-prueba", expiresAt);
    expect(jar.set).toHaveBeenCalledWith("__Host-session", "token-de-prueba", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });
  });

  it("en desarrollo usa un nombre simple y no exige https", async () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(sessionCookieName()).toBe("session");
    await setSessionCookie("t", expiresAt);
    expect(jar.set).toHaveBeenCalledWith(
      "session",
      "t",
      expect.objectContaining({ httpOnly: true, secure: false, sameSite: "lax" }),
    );
  });

  it("la lee y la borra por su nombre", async () => {
    vi.stubEnv("NODE_ENV", "production");
    jar.get.mockReturnValue({ value: "abc" });
    expect(await readSessionToken()).toBe("abc");
    expect(jar.get).toHaveBeenCalledWith("__Host-session");
    jar.get.mockReturnValue(undefined);
    expect(await readSessionToken()).toBeNull();
    await clearSessionCookie();
    expect(jar.delete).toHaveBeenCalledWith("__Host-session");
  });
});

describe("guardas del servidor", () => {
  const secretary: SessionUser = {
    staffUserId: "s1",
    role: STAFF_ROLES.SECRETARY,
    displayName: "Secretario",
  };
  const counselor: SessionUser = {
    staffUserId: "c1",
    role: STAFF_ROLES.COUNSELOR,
    displayName: "Consejero",
  };
  const authFor = (user: SessionUser | null): StaffAuth => ({
    login: vi.fn(),
    logout: vi.fn(),
    invalidateAllSessions: vi.fn(),
    authenticate: vi.fn(async () => user),
  });

  it("sin cookie no hay usuario y la guarda lanza «no autenticado» sin consultar la sesión", async () => {
    jar.get.mockReturnValue(undefined);
    const auth = authFor(secretary);
    expect(await getCurrentUser(auth)).toBeNull();
    await expect(requireActor(auth, PERMISSIONS.IMPORT_MEMBERS)).rejects.toBeInstanceOf(
      NotAuthenticatedError,
    );
    expect(auth.authenticate).not.toHaveBeenCalled();
  });

  it("con una cookie que ya no vale lanza «no autenticado»", async () => {
    jar.get.mockReturnValue({ value: "vencida" });
    await expect(requireActor(authFor(null), PERMISSIONS.IMPORT_MEMBERS)).rejects.toBeInstanceOf(
      NotAuthenticatedError,
    );
  });

  it("con sesión pero sin permiso lanza «prohibido»", async () => {
    jar.get.mockReturnValue({ value: "valida" });
    await expect(
      requireActor(authFor(counselor), PERMISSIONS.IMPORT_MEMBERS),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("con permiso devuelve al actor (id y rol de la sesión)", async () => {
    jar.get.mockReturnValue({ value: "valida" });
    expect(await requireActor(authFor(secretary), PERMISSIONS.IMPORT_MEMBERS)).toEqual({
      staffUserId: "s1",
      role: "SECRETARY",
    });
  });

  it("un consejero puede ver solo lo suyo", async () => {
    jar.get.mockReturnValue({ value: "valida" });
    const auth = authFor(counselor);
    await expect(
      requireActor(auth, PERMISSIONS.VIEW_INTERVIEWS, { ownerStaffUserId: "c1" }),
    ).resolves.toMatchObject({ staffUserId: "c1" });
    await expect(
      requireActor(auth, PERMISSIONS.VIEW_INTERVIEWS, { ownerStaffUserId: "c2" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
