import { describe, expect, it, vi } from "vitest";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  SESSION_TTL_HOURS,
} from "@/shared/constants/security.constants";
import { STAFF_ROLES } from "@/shared/constants/roles.constants";
import { createBcryptPasswordHasher } from "@/shared/crypto/bcrypt-password-hasher";
import { hashToken } from "@/shared/crypto/opaque-token";
import type { PasswordHasher } from "@/shared/crypto/password-hasher";
import { messages } from "@/shared/messages/messages.es";
import { createFixedClock } from "@/shared/time/fixed-clock";
import {
  createStaffAuth,
  describeLoginFailure,
  type StaffAccount,
  type StaffAuthStore,
  type StoredSession,
} from "./staff-auth";

const MINUTE_MS = 60_000;
const PASSWORD = "clave-correcta-123";
const realHasher = createBcryptPasswordHasher(4); // costo mínimo: acelera las pruebas

interface SessionRow {
  staffUserId: string;
  expiresAt: Date;
}

/** Base en memoria con las mismas reglas que la real. */
class FakeAuthStore implements StaffAuthStore {
  accounts = new Map<string, StaffAccount>();
  sessions = new Map<string, SessionRow>();
  calls = { findByUsername: 0, findSession: 0 };

  async findByUsername(username: string) {
    this.calls.findByUsername += 1;
    return [...this.accounts.values()].find((a) => a.username === username) ?? null;
  }
  async registerFailedLogin(id: string) {
    const a = this.get(id);
    a.failedLoginCount += 1;
    return a.failedLoginCount;
  }
  async lockAccount(id: string, until: Date) {
    const a = this.get(id);
    a.lockedUntil = until;
    a.failedLoginCount = 0;
  }
  async recordSuccessfulLogin(id: string) {
    const a = this.get(id);
    a.failedLoginCount = 0;
    a.lockedUntil = null;
  }
  async createSession(s: { staffUserId: string; tokenHash: string; expiresAt: Date }) {
    this.sessions.set(s.tokenHash, { staffUserId: s.staffUserId, expiresAt: s.expiresAt });
  }
  async findSession(tokenHash: string): Promise<StoredSession | null> {
    this.calls.findSession += 1;
    const row = this.sessions.get(tokenHash);
    if (!row) return null;
    const a = this.get(row.staffUserId);
    return {
      expiresAt: row.expiresAt,
      user: { staffUserId: a.id, role: a.role, displayName: a.displayName, isActive: a.isActive },
    };
  }
  async deleteSession(tokenHash: string) {
    this.sessions.delete(tokenHash);
  }
  async deleteSessionsOf(id: string) {
    for (const [h, s] of this.sessions) if (s.staffUserId === id) this.sessions.delete(h);
  }
  async deleteExpiredSessions(now: Date) {
    for (const [h, s] of this.sessions) if (s.expiresAt < now) this.sessions.delete(h);
  }
  private get(id: string): StaffAccount {
    const a = this.accounts.get(id);
    if (!a) throw new Error("cuenta inexistente");
    return a;
  }
}

async function setup(overrides: Partial<StaffAccount> = {}, hasher: PasswordHasher = realHasher) {
  const store = new FakeAuthStore();
  const clock = createFixedClock("2026-11-25T15:00:00Z");
  const account: StaffAccount = {
    id: "u1",
    username: "secretario",
    displayName: "Secretario",
    role: STAFF_ROLES.SECRETARY,
    passwordHash: await realHasher.hash(PASSWORD),
    isActive: true,
    failedLoginCount: 0,
    lockedUntil: null,
    ...overrides,
  };
  store.accounts.set(account.id, account);
  const auth = createStaffAuth({ store, hasher, clock });
  const login = (password = PASSWORD, username = "secretario") =>
    auth.login({ username, password });
  return { store, clock, account, auth, login };
}

describe("login correcto", () => {
  it("abre una sesión de 8 horas y guarda solo el hash del token", async () => {
    const { login, store, clock } = await setup();
    const result = await login();
    expect(result.status).toBe("LOGGED_IN");
    if (result.status !== "LOGGED_IN") return;
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.expiresAt).toEqual(
      new Date(clock.now().getTime() + SESSION_TTL_HOURS * 60 * MINUTE_MS),
    );
    expect(result.user).toEqual({
      staffUserId: "u1",
      role: "SECRETARY",
      displayName: "Secretario",
    });
    expect([...store.sessions.keys()]).toEqual([hashToken(result.token)]);
    expect(JSON.stringify([...store.sessions])).not.toContain(result.token);
  });

  it("no distingue mayúsculas ni espacios en el usuario", async () => {
    const { login } = await setup();
    expect((await login(PASSWORD, "  SecretarIO ")).status).toBe("LOGGED_IN");
  });

  it("cada inicio de sesión abre una sesión distinta", async () => {
    const { login, store } = await setup();
    const [a, b] = await Promise.all([login(), login()]);
    expect(a.status === "LOGGED_IN" && b.status === "LOGGED_IN" && a.token !== b.token).toBe(true);
    expect(store.sessions.size).toBe(2);
  });

  it("reinicia el contador de fallos y borra las sesiones vencidas", async () => {
    const { login, store, account, clock } = await setup({ failedLoginCount: 3 });
    store.sessions.set("vieja", {
      staffUserId: "u1",
      expiresAt: new Date(clock.now().getTime() - 1),
    });
    await login();
    expect(account.failedLoginCount).toBe(0);
    expect(store.sessions.has("vieja")).toBe(false);
  });
});

describe("credenciales inválidas", () => {
  it("contraseña equivocada, usuario inexistente y usuario desactivado dan el mismo resultado", async () => {
    const wrong = await setup();
    const inactive = await setup({ isActive: false });
    expect(await wrong.login("otra")).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(await wrong.login(PASSWORD, "nadie")).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(await inactive.login()).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(inactive.store.sessions.size).toBe(0);
  });

  it("para un usuario inexistente o desactivado también calcula un hash, para no delatarlo por el tiempo", async () => {
    const verify = vi.fn(realHasher.verify);
    const hash = vi.fn(realHasher.hash);
    const { login } = await setup({}, { hash, verify });
    hash.mockClear();
    verify.mockClear();
    await login(PASSWORD, "nadie");
    await login(PASSWORD, "nadie");
    expect(verify).toHaveBeenCalledTimes(2);
    expect(hash).toHaveBeenCalledTimes(1); // el hash de relleno se calcula una sola vez
  });

  it("una contraseña de más de 72 bytes no entra (y cuenta como intento fallido)", async () => {
    const { login, account } = await setup();
    expect(await login("a".repeat(80))).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(account.failedLoginCount).toBe(1);
  });

  it("una cuenta que todavía no se activó lo dice", async () => {
    const { login } = await setup({ passwordHash: null });
    expect(await login()).toEqual({ status: "NOT_ACTIVATED" });
  });
});

describe("bloqueo temporal", () => {
  it(`los primeros ${MAX_FAILED_LOGINS - 1} fallos solo avisan; el ${MAX_FAILED_LOGINS}º bloquea ${LOCKOUT_MINUTES} minutos`, async () => {
    const { login, account, clock } = await setup();
    for (let attempt = 1; attempt < MAX_FAILED_LOGINS; attempt += 1) {
      expect(await login("mala"), `intento ${attempt}`).toEqual({ status: "INVALID_CREDENTIALS" });
    }
    expect(await login("mala")).toEqual({ status: "LOCKED", retryAfterMinutes: LOCKOUT_MINUTES });
    expect(account.lockedUntil).toEqual(
      new Date(clock.now().getTime() + LOCKOUT_MINUTES * MINUTE_MS),
    );
    expect(account.failedLoginCount).toBe(0);
  });

  it("estando bloqueada ni la contraseña correcta entra, y ni se la comprueba", async () => {
    const verify = vi.fn(realHasher.verify);
    const { login, clock } = await setup({}, { hash: realHasher.hash, verify });
    for (let i = 0; i < MAX_FAILED_LOGINS; i += 1) await login("mala");
    verify.mockClear();
    clock.advance(90_000); // pasaron 1 minuto y medio
    expect(await login()).toEqual({ status: "LOCKED", retryAfterMinutes: LOCKOUT_MINUTES - 1 });
    expect(verify).not.toHaveBeenCalled();
  });

  it("informa los minutos que faltan redondeando hacia arriba, con un mínimo de 1", async () => {
    const { login, clock } = await setup();
    for (let i = 0; i < MAX_FAILED_LOGINS; i += 1) await login("mala");
    clock.advance(LOCKOUT_MINUTES * MINUTE_MS - 10_000); // faltan 10 segundos
    expect(await login()).toEqual({ status: "LOCKED", retryAfterMinutes: 1 });
  });

  it("al vencer el bloqueo entra con la contraseña correcta y arranca con intentos nuevos", async () => {
    const { login, account, clock } = await setup();
    for (let i = 0; i < MAX_FAILED_LOGINS; i += 1) await login("mala");
    clock.advance(LOCKOUT_MINUTES * MINUTE_MS + 1);
    expect(await login("mala")).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(account.failedLoginCount).toBe(1);
    expect((await login()).status).toBe("LOGGED_IN");
    expect(account).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
  });

  it("un inicio de sesión correcto en el medio reinicia la cuenta de fallos", async () => {
    const { login, account } = await setup();
    for (let i = 0; i < MAX_FAILED_LOGINS - 1; i += 1) await login("mala");
    await login();
    for (let i = 0; i < MAX_FAILED_LOGINS - 1; i += 1) await login("mala");
    expect(account.lockedUntil).toBeNull();
  });
});

describe("sesión", () => {
  it("authenticate devuelve al usuario mientras la sesión esté vigente", async () => {
    const { login, auth } = await setup();
    const result = await login();
    if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
    expect(await auth.authenticate(result.token)).toEqual({
      staffUserId: "u1",
      role: "SECRETARY",
      displayName: "Secretario",
    });
  });

  it("vence a las 8 horas y la sesión vencida se borra", async () => {
    const { login, auth, clock, store } = await setup();
    const result = await login();
    if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
    clock.advance(SESSION_TTL_HOURS * 60 * MINUTE_MS - 1);
    expect(await auth.authenticate(result.token)).not.toBeNull();
    clock.advance(1);
    expect(await auth.authenticate(result.token)).toBeNull();
    expect(store.sessions.size).toBe(0);
  });

  it("un token desconocido, vacío o desmesurado da null sin consultar la base cuando es obvio", async () => {
    const { auth, store } = await setup();
    expect(await auth.authenticate("token-inventado")).toBeNull();
    expect(await auth.authenticate("")).toBeNull();
    expect(await auth.authenticate("x".repeat(500))).toBeNull();
    expect(store.calls.findSession).toBe(1); // solo el primero llegó a la base
  });

  it("si desactivan al usuario, su sesión deja de valer", async () => {
    const { login, auth, account } = await setup();
    const result = await login();
    if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
    account.isActive = false;
    expect(await auth.authenticate(result.token)).toBeNull();
  });

  it("logout cierra la sesión y no falla con un token cualquiera", async () => {
    const { login, auth } = await setup();
    const result = await login();
    if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
    await auth.logout(result.token);
    expect(await auth.authenticate(result.token)).toBeNull();
    await expect(auth.logout("basura")).resolves.toBeUndefined();
    await expect(auth.logout("")).resolves.toBeUndefined();
  });

  it("invalidateAllSessions cierra todas las sesiones de esa persona y no las de otras", async () => {
    const { login, auth, store } = await setup();
    store.accounts.set("u2", {
      id: "u2",
      username: "otro",
      displayName: "Otro",
      role: STAFF_ROLES.COUNSELOR,
      passwordHash: await realHasher.hash(PASSWORD),
      isActive: true,
      failedLoginCount: 0,
      lockedUntil: null,
    });
    const first = await login();
    const second = await login();
    const other = await auth.login({ username: "otro", password: PASSWORD });
    await auth.invalidateAllSessions("u1");
    for (const result of [first, second]) {
      if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
      expect(await auth.authenticate(result.token)).toBeNull();
    }
    if (other.status !== "LOGGED_IN") throw new Error("no inició sesión");
    expect(await auth.authenticate(other.token)).not.toBeNull();
  });
});

describe("describeLoginFailure", () => {
  it("usa el mensaje específico del bloqueo, con singular y plural", () => {
    expect(describeLoginFailure({ status: "LOCKED", retryAfterMinutes: 15 })).toBe(
      messages.auth.locked(15),
    );
    expect(messages.auth.locked(15)).toContain("15 minutos");
    expect(messages.auth.locked(1)).toContain("1 minuto.");
    expect(describeLoginFailure({ status: "NOT_ACTIVATED" })).toBe(messages.auth.notActivated);
    expect(describeLoginFailure({ status: "INVALID_CREDENTIALS" })).toBe(
      messages.auth.invalidCredentials,
    );
  });
});
