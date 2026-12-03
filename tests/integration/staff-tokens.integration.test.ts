import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaffAuth } from "@/modules/auth/application/staff-auth";
import {
  checkStaffToken,
  completeStaffToken,
  issueStaffLink,
  type StaffTokenDeps,
} from "@/modules/auth/application/staff-tokens";
import { createPrismaStaffAuthStore } from "@/modules/auth/infrastructure/prisma-staff-auth-store";
import { createPrismaStaffTokenStore } from "@/modules/auth/infrastructure/prisma-staff-token-store";
import { STAFF_ROLES } from "@/shared/constants/roles.constants";
import { ACTIVATION_TOKEN_TTL_HOURS } from "@/shared/constants/security.constants";
import { createBcryptPasswordHasher } from "@/shared/crypto/bcrypt-password-hasher";
import { hashToken } from "@/shared/crypto/opaque-token";
import { getPrisma } from "@/shared/database/prisma";
import { createFixedClock } from "@/shared/time/fixed-clock";

/**
 * Pruebas de integración de los enlaces de activación y restablecimiento contra PostgreSQL real
 * (8.3). Crean usuarios propios (rol COUNSELOR) y los borran al terminar; los enlaces y las
 * sesiones se borran en cascada. Se niegan a correr si la base no es local.
 */

const prisma = getPrisma();
const hasher = createBcryptPasswordHasher(4); // costo mínimo de bcrypt para que las pruebas sean rápidas
const clock = createFixedClock("2026-11-25T15:00:00Z");
const deps: StaffTokenDeps = { store: createPrismaStaffTokenStore(prisma), hasher, clock };
const auth = createStaffAuth({ store: createPrismaStaffAuthStore(prisma), hasher, clock });
const RUN = randomBytes(4).toString("hex");
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const PASSWORD = "una-clave-larga-123";
const HOUR_MS = 3_600_000;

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

async function newUser(data: { withPassword?: boolean; isActive?: boolean } = {}) {
  counter += 1;
  const username = `it-${RUN}-${counter}`;
  const user = await prisma.staffUser.create({
    data: {
      username,
      displayName: `Prueba ${counter}`,
      role: STAFF_ROLES.COUNSELOR,
      isActive: data.isActive ?? true,
      passwordHash: data.withPassword ? await hasher.hash("clave-anterior-123") : null,
    },
  });
  createdIds.push(user.id);
  return { id: user.id, username };
}

async function issueFor(username: string, issuedById: string | null = null) {
  const result = await issueStaffLink(deps, { username }, issuedById);
  if (result.status !== "ISSUED") throw new Error(`no se emitió: ${result.status}`);
  return result;
}

const reload = (id: string) => prisma.staffUser.findUniqueOrThrow({ where: { id } });

beforeAll(() => assertLocalDatabase());

afterAll(async () => {
  await prisma.staffUser.deleteMany({ where: { id: { in: createdIds } } });
  await prisma.$disconnect();
});

describe("activación contra la base real", () => {
  it("de punta a punta: emitir, revisar, elegir la contraseña, y entrar con ella", async () => {
    const user = await newUser();
    const link = await issueFor(user.username);
    expect(link).toMatchObject({
      purpose: "ACTIVATION",
      expiresAt: new Date(clock.now().getTime() + ACTIVATION_TOKEN_TTL_HOURS * HOUR_MS),
    });

    const [row] = await prisma.staffToken.findMany({ where: { staffUserId: user.id } });
    expect(row).toMatchObject({
      tokenHash: hashToken(link.token),
      purpose: "ACTIVATION",
      usedAt: null,
      issuedById: null,
    });
    const raw = JSON.stringify(
      await prisma.$queryRaw`SELECT "tokenHash" FROM "StaffToken" WHERE "staffUserId" = ${user.id}`,
    );
    expect(raw).not.toContain(link.token);

    expect(await checkStaffToken(deps, link.token)).toMatchObject({
      status: "VALID",
      purpose: "ACTIVATION",
    });
    expect(await auth.login({ username: user.username, password: PASSWORD })).toEqual({
      status: "NOT_ACTIVATED",
    });

    expect(await completeStaffToken(deps, { token: link.token, password: PASSWORD })).toEqual({
      status: "DONE",
      purpose: "ACTIVATION",
    });
    const saved = await reload(user.id);
    expect(saved.passwordHash).not.toContain(PASSWORD);
    expect(await hasher.verify(PASSWORD, saved.passwordHash ?? "")).toBe(true);
    expect(
      (await prisma.staffToken.findFirstOrThrow({ where: { staffUserId: user.id } })).usedAt,
    ).toEqual(clock.now());
    expect((await auth.login({ username: user.username, password: PASSWORD })).status).toBe(
      "LOGGED_IN",
    );
  });

  it("el enlace se usa una sola vez", async () => {
    const user = await newUser();
    const { token } = await issueFor(user.username);
    expect((await completeStaffToken(deps, { token, password: PASSWORD })).status).toBe("DONE");
    expect(await completeStaffToken(deps, { token, password: "otra-clave-larga-1" })).toEqual({
      status: "USED",
    });
    expect(await hasher.verify(PASSWORD, (await reload(user.id)).passwordHash ?? "")).toBe(true);
  });

  it("dos pedidos a la vez con el mismo enlace: exactamente uno lo consigue", async () => {
    const user = await newUser();
    const { token } = await issueFor(user.username);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        completeStaffToken(deps, { token, password: `clave-larga-numero-${i}` }),
      ),
    );
    expect(results.filter((r) => r.status === "DONE")).toHaveLength(1);
    expect(results.filter((r) => r.status === "USED")).toHaveLength(5);
  });

  it("una contraseña que no cumple las reglas no gasta el enlace", async () => {
    const user = await newUser();
    const { token } = await issueFor(user.username);
    expect((await completeStaffToken(deps, { token, password: "corta" })).status).toBe(
      "INVALID_PASSWORD",
    );
    expect((await reload(user.id)).passwordHash).toBeNull();
    expect((await completeStaffToken(deps, { token, password: PASSWORD })).status).toBe("DONE");
  });

  it("vence a las 48 horas", async () => {
    const user = await newUser();
    const { token } = await issueFor(user.username);
    clock.advance(ACTIVATION_TOKEN_TTL_HOURS * HOUR_MS);
    expect(await checkStaffToken(deps, token)).toEqual({ status: "EXPIRED" });
    expect(await completeStaffToken(deps, { token, password: PASSWORD })).toEqual({
      status: "EXPIRED",
    });
    expect((await reload(user.id)).passwordHash).toBeNull();
    clock.advance(-ACTIVATION_TOKEN_TTL_HOURS * HOUR_MS);
  });

  it("un enlace nuevo reemplaza al anterior", async () => {
    const user = await newUser();
    const first = await issueFor(user.username);
    const second = await issueFor(user.username);
    expect((await checkStaffToken(deps, first.token)).status).toBe("USED");
    expect((await checkStaffToken(deps, second.token)).status).toBe("VALID");
  });

  it("inexistente y dado de baja", async () => {
    expect(await issueStaffLink(deps, { username: `nadie-${RUN}` }, null)).toEqual({
      status: "USER_NOT_FOUND",
    });
    const inactive = await newUser({ isActive: false });
    expect(await issueStaffLink(deps, { username: inactive.username }, null)).toEqual({
      status: "USER_INACTIVE",
    });
  });

  it("registra quién emitió el enlace cuando lo emite una persona del personal", async () => {
    const issuer = await newUser({ withPassword: true });
    const user = await newUser();
    await issueFor(user.username, issuer.id);
    expect(
      (await prisma.staffToken.findFirstOrThrow({ where: { staffUserId: user.id } })).issuedById,
    ).toBe(issuer.id);
  });
});

describe("restablecimiento contra la base real", () => {
  it("con contraseña emite uno de restablecimiento que cambia la clave, levanta el bloqueo y cierra las sesiones", async () => {
    const user = await newUser({ withPassword: true });
    const login = await auth.login({ username: user.username, password: "clave-anterior-123" });
    if (login.status !== "LOGGED_IN") throw new Error("no inició sesión");
    await prisma.staffUser.update({
      where: { id: user.id },
      data: { failedLoginCount: 4, lockedUntil: new Date(clock.now().getTime() + 600_000) },
    });

    const link = await issueFor(user.username);
    expect(link.purpose).toBe("PASSWORD_RESET");
    expect(await completeStaffToken(deps, { token: link.token, password: PASSWORD })).toEqual({
      status: "DONE",
      purpose: "PASSWORD_RESET",
    });

    expect(await auth.authenticate(login.token)).toBeNull(); // la sesión vieja ya no vale
    expect(await prisma.staffSession.count({ where: { staffUserId: user.id } })).toBe(0);
    expect(await reload(user.id)).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
    expect(
      (await auth.login({ username: user.username, password: "clave-anterior-123" })).status,
    ).toBe("INVALID_CREDENTIALS");
    expect((await auth.login({ username: user.username, password: PASSWORD })).status).toBe(
      "LOGGED_IN",
    );
  });
});
