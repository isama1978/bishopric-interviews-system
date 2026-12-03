import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMemberImport,
  type MemberImportDeps,
  type MemberImportStore,
} from "@/modules/members/application/member-import";
import { createPrismaMemberImportStore } from "@/modules/members/infrastructure/prisma-member-import-store";
import { getEnv } from "@/shared/config/env";
import { INTERVIEW_STATUSES } from "@/shared/constants/interview.constants";
import { STAFF_ROLES } from "@/shared/constants/roles.constants";
import { createAesGcmCipher } from "@/shared/crypto/aes-gcm-cipher";
import { getPrisma } from "@/shared/database/prisma";
import { createFixedClock } from "@/shared/time/fixed-clock";

/**
 * Pruebas de integración de la importación del padrón contra PostgreSQL real (7.8 y 7.18).
 * Requieren la base levantada y migrada.
 *
 * La importación borra a quien ya no figura en el archivo, así que estas pruebas NO miran la tabla
 * entera: el almacén se limita a los miembros que ellas mismas crean (uuid con un prefijo propio de
 * cada corrida). Los demás miembros de la base, reales o de prueba, ni se leen ni se tocan. Al
 * terminar se borra todo lo creado. Se niegan a correr si la base no es local.
 */

const prisma = getPrisma();
const cipher = createAesGcmCipher(getEnv().APP_ENCRYPTION_KEY);
const clock = createFixedClock("2026-11-24T22:00:00Z");
const RUN = randomBytes(4).toString("hex");
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const HEADER = "uuid,fullName,phone,email";

const uuid = (n: number) => `${RUN}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const isMine = (churchUuid: string) => churchUuid.startsWith(RUN);
const csv = (...lines: string[]) => [HEADER, ...lines].join("\n") + "\n";

const realStore = createPrismaMemberImportStore(prisma);
/** El almacén real, pero que solo "ve" a los miembros de esta corrida. */
const scopedStore: MemberImportStore = {
  ...realStore,
  listAll: async () => (await realStore.listAll()).filter((member) => isMine(member.churchUuid)),
};
const deps: MemberImportDeps = { store: scopedStore, cipher, clock };

const staffIds: string[] = [];
const leaderIds: string[] = [];
let categoryId = "";
let leaderId = "";

function assertLocalDatabase(): void {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    throw new Error(
      `Las pruebas de integración solo corren contra una base local (host actual: ${host}).`,
    );
  }
}

const mine = () =>
  prisma.member.findMany({
    where: { churchUuid: { startsWith: RUN } },
    orderBy: { churchUuid: "asc" },
  });
const memberByUuid = (n: number) =>
  prisma.member.findUniqueOrThrow({ where: { churchUuid: uuid(n) } });

async function insertMember(
  n: number,
  data: Partial<Parameters<typeof prisma.member.create>[0]["data"]> = {},
) {
  return prisma.member.create({
    data: {
      churchUuid: uuid(n),
      fullName: `Persona ${n}`,
      fullNameSearch: `persona ${n}`,
      ...data,
    },
  });
}

/** Una entrevista (de cualquier estado) para que el miembro tenga historial. */
async function addInterview(
  memberId: string,
  status: (typeof INTERVIEW_STATUSES)[keyof typeof INTERVIEW_STATUSES] = INTERVIEW_STATUSES.COMPLETED,
) {
  const startsAt = new Date("2026-01-13T22:00:00Z");
  return prisma.interview.create({
    data: {
      memberId,
      leaderId,
      categoryId,
      status,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60_000),
    },
  });
}

async function wipeMine(): Promise<void> {
  const members = await prisma.member.findMany({
    where: { churchUuid: { startsWith: RUN } },
    select: { id: true },
  });
  await prisma.interview.deleteMany({
    where: { memberId: { in: members.map((member) => member.id) } },
  });
  await prisma.member.deleteMany({ where: { churchUuid: { startsWith: RUN } } });
}

beforeAll(async () => {
  assertLocalDatabase();
  const staff = await prisma.staffUser.create({
    data: { username: `it-${RUN}`, displayName: "Prueba", role: STAFF_ROLES.COUNSELOR },
  });
  staffIds.push(staff.id);
  const leader = await prisma.leader.create({ data: { staffUserId: staff.id } });
  leaderIds.push(leader.id);
  leaderId = leader.id;
  categoryId = (await prisma.interviewCategory.create({ data: { name: `Prueba ${RUN}` } })).id;
});

afterAll(async () => {
  await wipeMine();
  await prisma.leader.deleteMany({ where: { id: { in: leaderIds } } });
  await prisma.staffUser.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.interviewCategory.deleteMany({ where: { id: categoryId } });
  await prisma.$disconnect();
});

describe("adaptador de Prisma", () => {
  it("createMany guarda todos los campos, con los valores por defecto, y no pierde filas con lotes chicos (7.18)", async () => {
    await wipeMine();
    const record = (n: number) => ({
      churchUuid: uuid(n),
      fullName: `Persona ${n}`,
      fullNameSearch: `persona ${n}`,
      phoneEnc: cipher.encrypt(`111${n}`),
      emailEnc: null,
      lastSyncedAt: clock.now(),
    });
    await realStore.createMany([record(1)]); // lote de 1: aquí se perdía la primera fila con skipDuplicates
    await realStore.createMany([record(2), record(3)]);
    await realStore.createMany([record(4), record(5), record(6)]);
    const saved = await mine();
    expect(saved.map((member) => member.churchUuid)).toEqual([1, 2, 3, 4, 5, 6].map(uuid));
    expect(saved[0]).toMatchObject({
      fullName: "Persona 1",
      fullNameSearch: "persona 1",
      emailEnc: null,
      isActive: true,
      phoneIsManual: false,
      emailIsManual: false,
      linkTokenVersion: 1,
      lastSyncedAt: clock.now(),
    });
    expect(saved[0]?.id).toBeTypeOf("string");
    expect(saved[0]?.updatedAt).toBeInstanceOf(Date);
    expect(cipher.decrypt(saved[0]?.phoneEnc ?? "")).toBe("1111");
  });

  it("createMany con un uuid repetido falla y no guarda nada de ese lote", async () => {
    await wipeMine();
    await insertMember(1);
    const record = (n: number) => ({
      churchUuid: uuid(n),
      fullName: `P ${n}`,
      fullNameSearch: `p ${n}`,
      phoneEnc: null,
      emailEnc: null,
      lastSyncedAt: clock.now(),
    });
    await expect(realStore.createMany([record(2), record(1)])).rejects.toThrow();
    expect((await mine()).map((member) => member.churchUuid)).toEqual([uuid(1)]);
  });

  it("listAll indica quién tiene historial, sea cual sea el estado de sus entrevistas", async () => {
    await wipeMine();
    const withHistory = await insertMember(1);
    const cancelledOnly = await insertMember(2);
    await insertMember(3);
    await addInterview(withHistory.id);
    await addInterview(cancelledOnly.id, INTERVIEW_STATUSES.CANCELLED_BY_MEMBER);
    const listed = (await scopedStore.listAll()).map(({ churchUuid, hasInterviews }) => [
      churchUuid,
      hasInterviews,
    ]);
    expect(listed).toEqual([
      [uuid(1), true],
      [uuid(2), true],
      [uuid(3), false],
    ]);
  });

  it("updateMany cambia solo los campos indicados y baja las marcas de «a mano»", async () => {
    await wipeMine();
    const original = await insertMember(1, {
      phoneEnc: cipher.encrypt("111"),
      phoneIsManual: true,
      emailEnc: cipher.encrypt("a@example.com"),
      isActive: false,
    });
    await realStore.updateMany([
      {
        id: original.id,
        fullName: "Nuevo Nombre",
        fullNameSearch: "nuevo nombre",
        phoneEnc: cipher.encrypt("222"),
        phoneIsManual: false,
        isActive: true,
      },
    ]);
    const updated = await memberByUuid(1);
    expect(updated).toMatchObject({
      fullName: "Nuevo Nombre",
      fullNameSearch: "nuevo nombre",
      isActive: true,
      phoneIsManual: false,
    });
    expect(cipher.decrypt(updated.phoneEnc ?? "")).toBe("222");
    expect(updated.emailEnc).toBe(original.emailEnc); // no se tocó
  });

  it("archiveMany deja al miembro inactivo y sin contactos, conservando el nombre", async () => {
    await wipeMine();
    const member = await insertMember(1, {
      phoneEnc: cipher.encrypt("111"),
      emailEnc: cipher.encrypt("a@example.com"),
      phoneIsManual: true,
      emailIsManual: true,
    });
    const other = await insertMember(2, { phoneEnc: cipher.encrypt("222") });
    await realStore.archiveMany([member.id]);
    expect(await memberByUuid(1)).toMatchObject({
      fullName: "Persona 1",
      isActive: false,
      phoneEnc: null,
      emailEnc: null,
      phoneIsManual: false,
      emailIsManual: false,
    });
    expect((await memberByUuid(2)).phoneEnc).toBe(other.phoneEnc); // el otro no se tocó
  });

  it("deleteMany borra solo a quien no tiene entrevistas, sin fallar (nunca pierde el historial)", async () => {
    await wipeMine();
    const free = await insertMember(1);
    const withHistory = await insertMember(2);
    await addInterview(withHistory.id);
    await expect(realStore.deleteMany([free.id, withHistory.id])).resolves.toBeUndefined();
    expect((await mine()).map((member) => member.churchUuid)).toEqual([uuid(2)]);
    expect(await prisma.interview.count({ where: { memberId: withHistory.id } })).toBe(1);
  });

  it("markSynced actualiza la fecha solo de los miembros indicados", async () => {
    await wipeMine();
    const first = await insertMember(1);
    await insertMember(2);
    await realStore.markSynced([first.id], new Date("2026-12-01T10:00:00Z"));
    expect((await memberByUuid(1)).lastSyncedAt).toEqual(new Date("2026-12-01T10:00:00Z"));
    expect((await memberByUuid(2)).lastSyncedAt).toBeNull();
  });
});

describe("importación completa contra la base real", () => {
  it("primera carga: crea los miembros con contactos cifrados y nombre de búsqueda normalizado", async () => {
    await wipeMine();
    const result = await applyMemberImport(
      deps,
      csv(
        `${uuid(1)},María-José Muñoz,+54 9 351 000-0001,ana@example.com`,
        `${uuid(2)},Luis Gómez,,`,
      ),
    );
    expect(result).toMatchObject({ status: "APPLIED", summary: { created: 2 } });
    const [first, second] = await mine();
    expect(first).toMatchObject({
      fullName: "María-José Muñoz",
      fullNameSearch: "maria jose munoz",
      isActive: true,
      lastSyncedAt: clock.now(),
    });
    expect(cipher.decrypt(first?.phoneEnc ?? "")).toBe("+54 9 351 000-0001");
    expect(second).toMatchObject({ phoneEnc: null, emailEnc: null });
    const raw = JSON.stringify(
      await prisma.$queryRaw`SELECT "phoneEnc", "emailEnc" FROM "Member" WHERE "churchUuid" LIKE ${`${RUN}%`}`,
    );
    expect(raw).not.toContain("000-0001");
    expect(raw).not.toContain("ana@example.com");
  });

  it("repetir el mismo archivo no cambia nada de lo importado", async () => {
    await wipeMine();
    const content = csv(`${uuid(1)},Ana Pérez,111,ana@example.com`, `${uuid(2)},Luis Gómez,,`);
    await applyMemberImport(deps, content);
    const before = (await mine()).map(({ updatedAt: _u, ...rest }) => rest);
    const second = await applyMemberImport(deps, content);
    expect(second).toMatchObject({
      status: "APPLIED",
      summary: { created: 0, unchanged: 2, deleted: 0, archived: 0 },
    });
    expect((await mine()).map(({ updatedAt: _u, ...rest }) => rest)).toEqual(before);
  });

  it("no pisa un contacto cargado a mano y lo informa como conflicto", async () => {
    await wipeMine();
    await insertMember(1, { phoneEnc: cipher.encrypt("111"), phoneIsManual: true });
    const result = await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,999,`));
    expect(result).toMatchObject({ summary: { contactConflicts: 1, phoneChanges: 0 } });
    const saved = await memberByUuid(1);
    expect(cipher.decrypt(saved.phoneEnc ?? "")).toBe("111");
    expect(saved.phoneIsManual).toBe(true);
  });

  it("quien ya no figura: sin entrevistas se borra; con entrevistas queda como historial y las entrevistas siguen", async () => {
    await wipeMine();
    await insertMember(1);
    await insertMember(2, { phoneEnc: cipher.encrypt("222") });
    const withHistory = await insertMember(3, {
      phoneEnc: cipher.encrypt("333"),
      emailEnc: cipher.encrypt("tres@example.com"),
      phoneIsManual: true,
    });
    await addInterview(withHistory.id);
    const result = await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,,`));
    expect(result).toMatchObject({ status: "APPLIED", summary: { deleted: 1, archived: 1 } });
    expect((await mine()).map((member) => member.churchUuid)).toEqual([uuid(1), uuid(3)]);
    expect(await memberByUuid(3)).toMatchObject({
      isActive: false,
      phoneEnc: null,
      emailEnc: null,
      phoneIsManual: false,
    });
    expect(await prisma.interview.count({ where: { memberId: withHistory.id } })).toBe(1);
  });

  it("si el archivo del historial vuelve a incluir al miembro, se reactiva (y la entrevista sigue siendo suya)", async () => {
    await wipeMine();
    const returning = await insertMember(1, { isActive: false });
    await addInterview(returning.id);
    await applyMemberImport(deps, csv(`${uuid(1)},Persona 1,111,`));
    const saved = await memberByUuid(1);
    expect(saved.isActive).toBe(true);
    expect(saved.id).toBe(returning.id);
    expect(cipher.decrypt(saved.phoneEnc ?? "")).toBe("111");
    expect(await prisma.interview.count({ where: { memberId: returning.id } })).toBe(1);
  });

  it("un archivo ilegible no toca nada", async () => {
    await wipeMine();
    await insertMember(1);
    await insertMember(2);
    expect(await applyMemberImport(deps, "uuid,fullName\n")).toMatchObject({
      status: "REJECTED",
      reason: "FILE_BLOCKED",
    });
    expect(await mine()).toHaveLength(2);
  });

  it("469 miembros: importa en lotes, y un segundo archivo con cambios los actualiza", async () => {
    await wipeMine();
    const line = (i: number, name = `Persona Número ${i}`) =>
      `${uuid(i)},${name},${i % 100 < 42 ? `351${String(i).padStart(7, "0")}` : ""},${i % 100 < 29 ? `p${i}@example.com` : ""}`;
    const first = await applyMemberImport(
      deps,
      csv(...Array.from({ length: 469 }, (_, i) => line(i + 1))),
    );
    expect(first).toMatchObject({ status: "APPLIED", summary: { created: 469 } });
    expect(await mine()).toHaveLength(469);

    // se mudan 5 (borrados), 3 cambian de nombre
    const second = await applyMemberImport(
      deps,
      csv(
        ...Array.from({ length: 464 }, (_, i) =>
          line(i + 1, i < 3 ? `Renombrada ${i + 1}` : undefined),
        ),
      ),
    );
    expect(second).toMatchObject({
      status: "APPLIED",
      summary: { created: 0, nameChanges: 3, deleted: 5, largeRemoval: false },
    });
    expect(await mine()).toHaveLength(464);
    expect((await memberByUuid(1)).fullNameSearch).toBe("renombrada 1");
  }, 60_000);
});
