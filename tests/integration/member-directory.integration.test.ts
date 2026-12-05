import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createPrismaMemberContactStore } from "@/modules/members/infrastructure/prisma-member-contact-store";
import { createPrismaMemberSearchStore } from "@/modules/members/infrastructure/prisma-member-search-store";
import { normalizeName } from "@/shared/text";

/**
 * Búsqueda por nombre y edición del teléfono contra PostgreSQL real. Usa un prefijo propio en el
 * uuid y una palabra única en los nombres, así no depende de (ni toca) otros miembros de la base.
 */
const RUN = Math.random().toString(36).slice(2, 8).replace(/[0-9]/g, "x");
const TAG = `zt${RUN}`;
const UUID_PREFIX = `itest-contact-${RUN}`;

let prisma: PrismaClient;
const search = () => createPrismaMemberSearchStore(prisma);
const contact = () => createPrismaMemberContactStore(prisma);
const ids: Record<string, string> = {};

async function seed(
  key: string,
  fullName: string,
  over: { phoneEnc?: string; isActive?: boolean; manual?: boolean } = {},
) {
  const member = await prisma.member.create({
    data: {
      churchUuid: `${UUID_PREFIX}-${key}`,
      fullName,
      fullNameSearch: normalizeName(fullName),
      phoneEnc: over.phoneEnc ?? null,
      phoneIsManual: over.manual ?? false,
      isActive: over.isActive ?? true,
    },
  });
  ids[key] = member.id;
}

beforeAll(async () => {
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 2 }),
  });
  await prisma.member.deleteMany({ where: { churchUuid: { startsWith: UUID_PREFIX } } });
  await seed("a", `${TAG} Núñez María`, { phoneEnc: "cifrado-a" });
  await seed("b", `${TAG} Pérez Juan`);
  await seed("c", `${TAG} Pérez José`, { phoneEnc: "cifrado-c" });
  await seed("baja", `${TAG} Pérez Baja`, { isActive: false });
});

afterAll(async () => {
  await prisma.member.deleteMany({ where: { churchUuid: { startsWith: UUID_PREFIX } } });
  await prisma.$disconnect();
});

describe("búsqueda por nombre (PostgreSQL real)", () => {
  it("encuentra sin importar acentos, ñ, mayúsculas ni el orden de las palabras", async () => {
    const found = await search().searchActive(["maria", "nunez", TAG], 10);
    expect(found.map((member) => member.id)).toEqual([ids.a]);
    const byFragment = await search().searchActive(["nun", TAG], 10);
    expect(byFragment.map((member) => member.id)).toEqual([ids.a]);
  });

  it("exige todas las palabras y deja afuera a los inactivos", async () => {
    const found = await search().searchActive(["perez", TAG], 10);
    expect(found.map((member) => member.id).sort()).toEqual([ids.b, ids.c].sort());
    expect(found.map((member) => member.id)).not.toContain(ids.baja);
  });

  it("ordena alfabéticamente y respeta el máximo", async () => {
    const all = await search().searchActive([TAG], 10);
    expect(all.map((member) => member.fullName)).toEqual([
      `${TAG} Núñez María`,
      `${TAG} Pérez José`,
      `${TAG} Pérez Juan`,
    ]);
    expect(await search().searchActive([TAG], 2)).toHaveLength(2);
  });

  it("indica si hay teléfono, sin devolverlo", async () => {
    const all = await search().searchActive([TAG], 10);
    const byId = new Map(all.map((member) => [member.id, member]));
    expect(byId.get(ids.a!)?.hasPhone).toBe(true);
    expect(byId.get(ids.b!)?.hasPhone).toBe(false);
    for (const member of all)
      expect(Object.keys(member).sort()).toEqual(["fullName", "hasPhone", "id"]);
  });

  it("los comodines de LIKE no se interpretan como patrón", async () => {
    expect(await search().searchActive(["%"], 10)).toEqual([]);
    expect(await search().searchActive(["_", TAG], 10)).toEqual([]);
  });
});

describe("edición del teléfono (PostgreSQL real)", () => {
  it("guarda el teléfono cifrado y la marca, y no toca otros datos", async () => {
    await expect(contact().setPhone(ids.b!, "nuevo-cifrado", true)).resolves.toBe(true);
    const row = await prisma.member.findUniqueOrThrow({ where: { id: ids.b! } });
    expect(row.phoneEnc).toBe("nuevo-cifrado");
    expect(row.phoneIsManual).toBe(true);
    expect(row.fullName).toBe(`${TAG} Pérez Juan`);
    expect(row.isActive).toBe(true);
  });

  it("al borrarlo, el teléfono queda en null y la marca en falso", async () => {
    await expect(contact().setPhone(ids.b!, null, false)).resolves.toBe(true);
    const row = await prisma.member.findUniqueOrThrow({ where: { id: ids.b! } });
    expect(row.phoneEnc).toBeNull();
    expect(row.phoneIsManual).toBe(false);
  });

  it("no le carga teléfono a un inactivo ni a un id que no existe", async () => {
    await expect(contact().setPhone(ids.baja!, "x", true)).resolves.toBe(false);
    await expect(contact().setPhone("no-existe", "x", true)).resolves.toBe(false);
    const row = await prisma.member.findUniqueOrThrow({ where: { id: ids.baja! } });
    expect(row.phoneEnc).toBeNull();
  });

  it("find devuelve lo necesario, también para un inactivo", async () => {
    expect(await contact().find(ids.baja!)).toMatchObject({ id: ids.baja, isActive: false });
    expect(await contact().find("no-existe")).toBeNull();
  });
});
