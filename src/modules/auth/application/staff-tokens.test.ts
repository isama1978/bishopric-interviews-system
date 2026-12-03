import { describe, expect, it, vi } from "vitest";
import type { StaffTokenPurpose } from "@/shared/constants/auth.constants";
import {
  ACTIVATION_TOKEN_TTL_HOURS,
  PASSWORD_RESET_TOKEN_TTL_HOURS,
} from "@/shared/constants/security.constants";
import { createBcryptPasswordHasher } from "@/shared/crypto/bcrypt-password-hasher";
import { hashToken } from "@/shared/crypto/opaque-token";
import { messages } from "@/shared/messages/messages.es";
import { createFixedClock } from "@/shared/time/fixed-clock";
import {
  buildStaffLink,
  checkStaffToken,
  completeStaffToken,
  issueStaffLink,
  type StaffTokenDeps,
  type StaffTokenStore,
  type StaffTokenUser,
  type StoredStaffToken,
} from "./staff-tokens";

const HOUR_MS = 3_600_000;
const GOOD_PASSWORD = "una-clave-larga-123";
const hasher = createBcryptPasswordHasher(4); // costo mínimo para acelerar las pruebas

interface TokenRow {
  id: string;
  staffUserId: string;
  purpose: StaffTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  issuedById: string | null;
}
interface UserRow extends StaffTokenUser {
  passwordHash: string | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
  sessions: number;
}

class FakeTokenStore implements StaffTokenStore {
  users = new Map<string, UserRow>();
  tokens = new Map<string, TokenRow>();
  private nextId = 1;

  async findUserById(id: string) {
    return this.view(this.users.get(id));
  }
  async findUserByUsername(username: string) {
    return this.view([...this.users.values()].find((u) => u.username === username));
  }
  async invalidatePendingTokens(staffUserId: string, purpose: StaffTokenPurpose, now: Date) {
    for (const t of this.tokens.values())
      if (t.staffUserId === staffUserId && t.purpose === purpose && t.usedAt === null)
        t.usedAt = now;
  }
  async createToken(t: Omit<TokenRow, "id" | "usedAt">) {
    this.tokens.set(t.tokenHash, { ...t, id: `t${this.nextId++}`, usedAt: null });
  }
  async findToken(tokenHash: string): Promise<StoredStaffToken | null> {
    const t = this.tokens.get(tokenHash);
    const user = t && this.view(this.users.get(t.staffUserId));
    return t && user
      ? { id: t.id, purpose: t.purpose, expiresAt: t.expiresAt, usedAt: t.usedAt, user }
      : null;
  }
  async completeWithPassword(i: {
    tokenId: string;
    staffUserId: string;
    passwordHash: string;
    now: Date;
  }) {
    const t = [...this.tokens.values()].find((x) => x.id === i.tokenId);
    if (!t || t.usedAt !== null || t.expiresAt <= i.now) return false;
    t.usedAt = i.now;
    const u = this.users.get(i.staffUserId);
    if (!u) return false;
    Object.assign(u, {
      passwordHash: i.passwordHash,
      hasPassword: true,
      failedLoginCount: 0,
      lockedUntil: null,
      sessions: 0,
    });
    return true;
  }
  private view(u: UserRow | undefined): StaffTokenUser | null {
    return u
      ? {
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          isActive: u.isActive,
          hasPassword: u.hasPassword,
        }
      : null;
  }
}

function setup(user: Partial<UserRow> = {}) {
  const store = new FakeTokenStore();
  const clock = createFixedClock("2026-11-25T15:00:00Z");
  store.users.set("u1", {
    id: "u1",
    username: "secretario",
    displayName: "Secretario",
    isActive: true,
    hasPassword: false,
    passwordHash: null,
    failedLoginCount: 3,
    lockedUntil: new Date("2027-01-01T00:00:00Z"),
    sessions: 2,
    ...user,
  });
  const deps: StaffTokenDeps = { store, hasher, clock };
  return { store, clock, deps, user: store.users.get("u1") as UserRow };
}

async function issued(deps: StaffTokenDeps) {
  const result = await issueStaffLink(deps, { username: "secretario" }, null);
  if (result.status !== "ISSUED") throw new Error(`no se emitió: ${result.status}`);
  return result;
}

describe("issueStaffLink", () => {
  it("sin contraseña emite un enlace de activación de 48 horas y guarda solo el hash", async () => {
    const { deps, store, clock } = setup();
    const result = await issueStaffLink(deps, { username: "secretario" }, "admin-1");
    expect(result).toMatchObject({
      status: "ISSUED",
      purpose: "ACTIVATION",
      user: { id: "u1", username: "secretario" },
    });
    if (result.status !== "ISSUED") return;
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.expiresAt).toEqual(
      new Date(clock.now().getTime() + ACTIVATION_TOKEN_TTL_HOURS * HOUR_MS),
    );
    const [row] = [...store.tokens.values()];
    expect(row).toMatchObject({
      tokenHash: hashToken(result.token),
      issuedById: "admin-1",
      staffUserId: "u1",
      usedAt: null,
    });
    expect(JSON.stringify([...store.tokens.values()])).not.toContain(result.token);
  });

  it("con contraseña emite un enlace de restablecimiento de 24 horas", async () => {
    const { deps, clock } = setup({ hasPassword: true, passwordHash: "x" });
    const result = await issued(deps);
    expect(result.purpose).toBe("PASSWORD_RESET");
    expect(result.expiresAt).toEqual(
      new Date(clock.now().getTime() + PASSWORD_RESET_TOKEN_TTL_HOURS * HOUR_MS),
    );
  });

  it("encuentra al usuario sin importar mayúsculas o espacios, o por id", async () => {
    const { deps } = setup();
    expect((await issueStaffLink(deps, { username: "  SecretarIO " }, null)).status).toBe("ISSUED");
    expect((await issueStaffLink(deps, { staffUserId: "u1" }, null)).status).toBe("ISSUED");
  });

  it("no existe o está dado de baja", async () => {
    expect(await issueStaffLink(setup().deps, { username: "nadie" }, null)).toEqual({
      status: "USER_NOT_FOUND",
    });
    expect(await issueStaffLink(setup().deps, { staffUserId: "nadie" }, null)).toEqual({
      status: "USER_NOT_FOUND",
    });
    expect(
      await issueStaffLink(setup({ isActive: false }).deps, { username: "secretario" }, null),
    ).toEqual({ status: "USER_INACTIVE" });
  });

  it("un enlace nuevo deja sin efecto el anterior del mismo tipo", async () => {
    const { deps } = setup();
    const first = await issued(deps);
    const second = await issued(deps);
    expect((await checkStaffToken(deps, first.token)).status).toBe("USED");
    expect((await checkStaffToken(deps, second.token)).status).toBe("VALID");
  });

  it("arma la dirección completa con la ruta de cada tipo", () => {
    expect(buildStaffLink("http://localhost:3000", "ACTIVATION", "abc")).toBe(
      "http://localhost:3000/activar/abc",
    );
    expect(buildStaffLink("https://agenda.example.com", "PASSWORD_RESET", "abc")).toBe(
      "https://agenda.example.com/restablecer/abc",
    );
  });
});

describe("checkStaffToken", () => {
  it("un enlace vigente es válido y trae el nombre para saludar", async () => {
    const { deps } = setup();
    const { token } = await issued(deps);
    expect(await checkStaffToken(deps, token)).toEqual({
      status: "VALID",
      purpose: "ACTIVATION",
      displayName: "Secretario",
    });
  });

  it("vence justo a las 48 horas", async () => {
    const { deps, clock } = setup();
    const { token } = await issued(deps);
    clock.advance(ACTIVATION_TOKEN_TTL_HOURS * HOUR_MS - 1);
    expect((await checkStaffToken(deps, token)).status).toBe("VALID");
    clock.advance(1);
    expect((await checkStaffToken(deps, token)).status).toBe("EXPIRED");
  });

  it("desconocido, vacío, desmesurado o de alguien dado de baja: inválido", async () => {
    const { deps, user } = setup();
    const { token } = await issued(deps);
    for (const bad of ["inventado", "", "x".repeat(500)])
      expect(await checkStaffToken(deps, bad), bad).toEqual({ status: "INVALID" });
    user.isActive = false;
    expect(await checkStaffToken(deps, token)).toEqual({ status: "INVALID" });
  });
});

describe("completeStaffToken", () => {
  it("activa la cuenta: guarda el hash de la contraseña (no la contraseña), levanta bloqueos y cierra sesiones", async () => {
    const { deps, store, user } = setup();
    const { token } = await issued(deps);
    expect(await completeStaffToken(deps, { token, password: GOOD_PASSWORD })).toEqual({
      status: "DONE",
      purpose: "ACTIVATION",
    });
    expect(user.passwordHash).not.toContain(GOOD_PASSWORD);
    expect(await hasher.verify(GOOD_PASSWORD, user.passwordHash ?? "")).toBe(true);
    expect(user).toMatchObject({
      hasPassword: true,
      failedLoginCount: 0,
      lockedUntil: null,
      sessions: 0,
    });
    expect([...store.tokens.values()][0]?.usedAt).not.toBeNull();
  });

  it("el enlace se usa una sola vez", async () => {
    const { deps } = setup();
    const { token } = await issued(deps);
    await completeStaffToken(deps, { token, password: GOOD_PASSWORD });
    expect(await completeStaffToken(deps, { token, password: "otra-clave-larga-1" })).toEqual({
      status: "USED",
    });
    expect((await checkStaffToken(deps, token)).status).toBe("USED");
  });

  it("una contraseña corta o demasiado larga se rechaza con su mensaje y el enlace sigue valiendo", async () => {
    const { deps } = setup();
    const { token } = await issued(deps);
    expect(await completeStaffToken(deps, { token, password: "corta" })).toEqual({
      status: "INVALID_PASSWORD",
      message: messages.validation.tooShort(10),
    });
    expect(await completeStaffToken(deps, { token, password: "a".repeat(80) })).toEqual({
      status: "INVALID_PASSWORD",
      message: messages.validation.passwordTooLong,
    });
    expect((await checkStaffToken(deps, token)).status).toBe("VALID");
    expect((await completeStaffToken(deps, { token, password: GOOD_PASSWORD })).status).toBe(
      "DONE",
    );
  });

  it("restablecer también cierra las sesiones y cambia la contraseña", async () => {
    const { deps, user } = setup({ hasPassword: true, passwordHash: "viejo" });
    const { token } = await issued(deps);
    expect(await completeStaffToken(deps, { token, password: GOOD_PASSWORD })).toEqual({
      status: "DONE",
      purpose: "PASSWORD_RESET",
    });
    expect(user.passwordHash).not.toBe("viejo");
    expect(user.sessions).toBe(0);
  });

  it("un enlace vencido o inválido se informa antes de mirar la contraseña ni calcular el hash", async () => {
    const hash = vi.fn(hasher.hash);
    const { deps, clock } = setup();
    const { token } = await issued({ ...deps, hasher: { hash, verify: hasher.verify } });
    clock.advance(ACTIVATION_TOKEN_TTL_HOURS * HOUR_MS);
    expect(
      await completeStaffToken(
        { ...deps, hasher: { hash, verify: hasher.verify } },
        { token, password: "x" },
      ),
    ).toEqual({ status: "EXPIRED" });
    expect(
      await completeStaffToken(
        { ...deps, hasher: { hash, verify: hasher.verify } },
        { token: "inventado", password: "x" },
      ),
    ).toEqual({ status: "INVALID" });
    expect(hash).not.toHaveBeenCalled();
  });

  it("si otro pedido lo consumió justo antes, devuelve «usado» y no cambia la contraseña", async () => {
    const { deps, store, user } = setup();
    const { token } = await issued(deps);
    store.completeWithPassword = async () => false;
    expect(await completeStaffToken(deps, { token, password: GOOD_PASSWORD })).toEqual({
      status: "USED",
    });
    expect(user.passwordHash).toBeNull();
  });
});
