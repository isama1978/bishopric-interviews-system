import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaffAuth, type StaffAuth } from "@/modules/auth/application/staff-auth";
import { createPrismaStaffAuthStore } from "@/modules/auth/infrastructure/prisma-staff-auth-store";
import { STAFF_ROLES } from "@/shared/constants/roles.constants";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  SESSION_TTL_HOURS,
} from "@/shared/constants/security.constants";
import { createBcryptPasswordHasher } from "@/shared/crypto/bcrypt-password-hasher";
import { hashToken } from "@/shared/crypto/opaque-token";
import { getPrisma } from "@/shared/database/prisma";
import { createFixedClock } from "@/shared/time/fixed-clock";

/**
 * Pruebas de integración del inicio de sesión y las sesiones contra PostgreSQL real (8.5 y 8.6).
 * Crean usuarios propios (rol COUNSELOR, para no chocar con el obispo o el secretario reales) y los
 * borran al terminar; sus sesiones se borran en cascada. Se niegan a correr si la base no es local.
 */

const prisma = getPrisma();
const hasher = createBcryptPasswordHasher(4); // costo mínimo de bcrypt para que las pruebas sean rápidas
const clock = createFixedClock("2026-11-25T15:00:00Z");
const auth: StaffAuth = createStaffAuth({
  store: createPrismaStaffAuthStore(prisma),
  hasher,
  clock,
});
const RUN = randomBytes(4).toString("hex");
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const PASSWORD = "clave-correcta-123";
const MINUTE_MS = 60_000;

let counter = 0;
const createdIds: string[] = [];

function assertLocalDatabase(): void {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    throw new Error(
      `Las pruebas de integración solo corren contra una base local (host actual: ${host}).`,
    );
  }
}

async function newUser(overrides: { isActive?: boolean; withPassword?: boolean } = {}) {
  counter += 1;
  const username = `it-${RUN}-${counter}`;
  const user = await prisma.staffUser.create({
    data: {
      username,
      displayName: `Prueba ${counter}`,
      role: STAFF_ROLES.COUNSELOR,
      isActive: overrides.isActive ?? true,
      passwordHash: overrides.withPassword === false ? null : await hasher.hash(PASSWORD),
    },
  });
  createdIds.push(user.id);
  return {
    id: user.id,
    username,
    login: (password = PASSWORD) => auth.login({ username, password }),
  };
}

const reload = (id: string) => prisma.staffUser.findUniqueOrThrow({ where: { id } });
const sessionsOf = (id: string) => prisma.staffSession.findMany({ where: { staffUserId: id } });

beforeAll(() => assertLocalDatabase());

afterAll(async () => {
  await prisma.staffUser.deleteMany({ where: { id: { in: createdIds } } }); // las sesiones se borran en cascada
  await prisma.$disconnect();
});

describe("inicio de sesión contra la base real", () => {
  it("abre una sesión de 8 horas y en la base queda solo el hash del token", async () => {
    const user = await newUser();
    const result = await user.login();
    if (result.status !== "LOGGED_IN") throw new Error(`no inició sesión: ${result.status}`);
    const [session] = await sessionsOf(user.id);
    expect(session?.tokenHash).toBe(hashToken(result.token));
    expect(session?.expiresAt).toEqual(
      new Date(clock.now().getTime() + SESSION_TTL_HOURS * 60 * MINUTE_MS),
    );
    const raw = JSON.stringify(
      await prisma.$queryRaw`SELECT "tokenHash" FROM "StaffSession" WHERE "staffUserId" = ${user.id}`,
    );
    expect(raw).not.toContain(result.token);
    expect(await auth.authenticate(result.token)).toEqual({
      staffUserId: user.id,
      role: "COUNSELOR",
      displayName: expect.any(String),
    });
  });

  it("contraseña equivocada, inactivo y sin activar", async () => {
    const wrong = await newUser();
    const inactive = await newUser({ isActive: false });
    const notActivated = await newUser({ withPassword: false });
    expect(await wrong.login("otra")).toEqual({ status: "INVALID_CREDENTIALS" });
    expect((await reload(wrong.id)).failedLoginCount).toBe(1);
    expect(await inactive.login()).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(await notActivated.login()).toEqual({ status: "NOT_ACTIVATED" });
    expect(await auth.login({ username: `nadie-${RUN}`, password: PASSWORD })).toEqual({
      status: "INVALID_CREDENTIALS",
    });
    expect(await sessionsOf(inactive.id)).toHaveLength(0);
  });
});

describe("bloqueo temporal contra la base real", () => {
  it(`bloquea ${LOCKOUT_MINUTES} minutos al ${MAX_FAILED_LOGINS}º fallo, ni la contraseña correcta entra, y al vencer vuelve a andar`, async () => {
    const user = await newUser();
    for (let i = 1; i < MAX_FAILED_LOGINS; i += 1)
      expect(await user.login("mala")).toEqual({ status: "INVALID_CREDENTIALS" });
    expect(await user.login("mala")).toEqual({
      status: "LOCKED",
      retryAfterMinutes: LOCKOUT_MINUTES,
    });
    expect(await reload(user.id)).toMatchObject({
      failedLoginCount: 0,
      lockedUntil: new Date(clock.now().getTime() + LOCKOUT_MINUTES * MINUTE_MS),
    });
    expect(await user.login()).toEqual({ status: "LOCKED", retryAfterMinutes: LOCKOUT_MINUTES });
    expect(await sessionsOf(user.id)).toHaveLength(0);

    clock.advance(LOCKOUT_MINUTES * MINUTE_MS + 1);
    expect((await user.login()).status).toBe("LOGGED_IN");
    expect(await reload(user.id)).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
    clock.advance(-(LOCKOUT_MINUTES * MINUTE_MS + 1));
  });

  it("varios intentos fallidos a la vez no pierden la cuenta: exactamente uno dispara el bloqueo", async () => {
    const user = await newUser();
    const results = await Promise.all(
      Array.from({ length: MAX_FAILED_LOGINS }, () => user.login("mala")),
    );
    const statuses = results.map((result) => result.status).sort();
    expect(statuses).toEqual([
      ...Array(MAX_FAILED_LOGINS - 1).fill("INVALID_CREDENTIALS"),
      "LOCKED",
    ]);
    expect((await reload(user.id)).lockedUntil).not.toBeNull();
  });

  it("un intento correcto reinicia el contador", async () => {
    const user = await newUser();
    await user.login("mala");
    await user.login("mala");
    expect((await reload(user.id)).failedLoginCount).toBe(2);
    await user.login();
    expect((await reload(user.id)).failedLoginCount).toBe(0);
  });
});

describe("sesiones contra la base real", () => {
  it("logout cierra la sesión, e invalidateAllSessions cierra todas las de esa persona y solo las suyas", async () => {
    const user = await newUser();
    const other = await newUser();
    const a = await user.login();
    const b = await user.login();
    const o = await other.login();
    if (a.status !== "LOGGED_IN" || b.status !== "LOGGED_IN" || o.status !== "LOGGED_IN")
      throw new Error("no inició sesión");
    await auth.logout(a.token);
    expect(await auth.authenticate(a.token)).toBeNull();
    expect(await sessionsOf(user.id)).toHaveLength(1);
    await auth.invalidateAllSessions(user.id);
    expect(await sessionsOf(user.id)).toHaveLength(0);
    expect(await auth.authenticate(b.token)).toBeNull();
    expect(await auth.authenticate(o.token)).not.toBeNull();
  });

  it("una sesión vencida no sirve y se borra; al iniciar sesión se limpian las vencidas", async () => {
    const user = await newUser();
    const result = await user.login();
    if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
    await prisma.staffSession.create({
      data: {
        staffUserId: user.id,
        tokenHash: `vencida-${RUN}`,
        expiresAt: new Date(clock.now().getTime() - 1),
      },
    });
    await user.login();
    expect(await prisma.staffSession.count({ where: { tokenHash: `vencida-${RUN}` } })).toBe(0);

    clock.advance(SESSION_TTL_HOURS * 60 * MINUTE_MS + 1);
    expect(await auth.authenticate(result.token)).toBeNull();
    expect(await prisma.staffSession.count({ where: { tokenHash: hashToken(result.token) } })).toBe(
      0,
    );
    clock.advance(-(SESSION_TTL_HOURS * 60 * MINUTE_MS + 1));
  });

  it("si desactivan al usuario, sus sesiones dejan de valer", async () => {
    const user = await newUser();
    const result = await user.login();
    if (result.status !== "LOGGED_IN") throw new Error("no inició sesión");
    await prisma.staffUser.update({ where: { id: user.id }, data: { isActive: false } });
    expect(await auth.authenticate(result.token)).toBeNull();
  });

  it("al borrar al usuario sus sesiones se borran en cascada", async () => {
    const user = await newUser();
    await user.login();
    await prisma.staffUser.delete({ where: { id: user.id } });
    createdIds.splice(createdIds.indexOf(user.id), 1);
    expect(await sessionsOf(user.id)).toHaveLength(0);
  });
});
