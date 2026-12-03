import { IMPORT_BATCH_SIZE } from "@/shared/constants/import.constants";
import { decryptOptional, encryptOptional } from "@/shared/crypto/optional-cipher";
import type { TextCipher } from "@/shared/crypto/text-cipher";
import { normalizeName } from "@/shared/text";
import type { Clock } from "@/shared/time/clock";
import { parseMemberCsv, type MemberCsvIssue } from "../domain/member-csv";
import {
  planMemberImport,
  type ExistingMemberView,
  type MemberImportPlan,
  type MemberImportSummary,
} from "../domain/member-import-plan";

/** Un miembro como está guardado: los contactos viajan cifrados. */
export interface StoredMember {
  id: string;
  churchUuid: string;
  fullName: string;
  phoneEnc: string | null;
  emailEnc: string | null;
  phoneIsManual: boolean;
  emailIsManual: boolean;
  isActive: boolean;
  hasInterviews: boolean;
}

export interface NewMemberRecord {
  churchUuid: string;
  fullName: string;
  fullNameSearch: string;
  phoneEnc: string | null;
  emailEnc: string | null;
  lastSyncedAt: Date;
}

/** Solo trae los campos que cambian. */
export interface MemberUpdateRecord {
  id: string;
  fullName?: string;
  fullNameSearch?: string;
  phoneEnc?: string;
  phoneIsManual?: false;
  emailEnc?: string;
  emailIsManual?: false;
  isActive?: true;
}

/**
 * Lo que la importación necesita de la base. Cada operación recibe un lote chico; la
 * implementación real (Prisma) las ejecuta en una transacción.
 */
export interface MemberImportStore {
  listAll(): Promise<StoredMember[]>;
  createMany(members: NewMemberRecord[]): Promise<void>;
  updateMany(updates: MemberUpdateRecord[]): Promise<void>;
  /** Deja al miembro como historial: inactivo y sin contactos (se borran teléfono, correo y marcas de «a mano»). */
  archiveMany(ids: string[]): Promise<void>;
  deleteMany(ids: string[]): Promise<void>;
  markSynced(ids: string[], at: Date): Promise<void>;
}

export interface MemberImportDeps {
  store: MemberImportStore;
  cipher: TextCipher;
  clock: Clock;
}

export type MemberImportRejection = {
  status: "REJECTED";
  /** FILE_BLOCKED: el archivo no se pudo leer. NO_VALID_ROWS: no queda ninguna fila válida. En ambos casos no se toca nada. */
  reason: "FILE_BLOCKED" | "NO_VALID_ROWS";
  issues: MemberCsvIssue[];
};

export type MemberImportPreview =
  | { status: "READY"; summary: MemberImportSummary; issues: MemberCsvIssue[] }
  | MemberImportRejection;

export type MemberImportResult =
  | { status: "APPLIED"; summary: MemberImportSummary; issues: MemberCsvIssue[] }
  /** Faltan muchos miembros activos: no se borró nada. Se vuelve a llamar con `confirmLargeRemoval: true`. */
  | { status: "NEEDS_CONFIRMATION"; summary: MemberImportSummary; issues: MemberCsvIssue[] }
  | MemberImportRejection;

export interface ApplyMemberImportOptions {
  confirmLargeRemoval?: boolean;
}

type PreparedPlan = { plan: MemberImportPlan; issues: MemberCsvIssue[] } | MemberImportRejection;

function toView(member: StoredMember, cipher: TextCipher): ExistingMemberView {
  return {
    id: member.id,
    churchUuid: member.churchUuid,
    fullName: member.fullName,
    phone: decryptOptional(cipher, member.phoneEnc),
    email: decryptOptional(cipher, member.emailEnc),
    phoneIsManual: member.phoneIsManual,
    emailIsManual: member.emailIsManual,
    isActive: member.isActive,
    hasInterviews: member.hasInterviews,
  };
}

/**
 * Lee el archivo, lo compara con lo guardado y arma el plan, sin escribir nada. Un archivo ilegible
 * o sin ninguna fila válida se rechaza ANTES de mirar la base: nunca puede dar de baja a nadie.
 */
async function prepare(deps: MemberImportDeps, content: string): Promise<PreparedPlan> {
  const parsed = parseMemberCsv(content);
  if (parsed.blocked) return { status: "REJECTED", reason: "FILE_BLOCKED", issues: parsed.issues };
  if (parsed.rows.length === 0)
    return { status: "REJECTED", reason: "NO_VALID_ROWS", issues: parsed.issues };
  const stored = await deps.store.listAll();
  const plan = planMemberImport({
    rows: parsed.rows,
    presentUuids: parsed.presentUuids,
    totalRows: parsed.totalRows,
    existing: stored.map((member) => toView(member, deps.cipher)),
  });
  return { plan, issues: parsed.issues };
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

async function inBatches<T>(
  items: readonly T[],
  write: (batch: T[]) => Promise<void>,
): Promise<void> {
  for (const batch of chunk(items, IMPORT_BATCH_SIZE)) await write(batch);
}

async function execute(
  { store, cipher, clock }: MemberImportDeps,
  plan: MemberImportPlan,
): Promise<void> {
  const now = clock.now();
  await inBatches(plan.creates, (batch) =>
    store.createMany(
      batch.map((member) => ({
        churchUuid: member.churchUuid,
        fullName: member.fullName,
        fullNameSearch: normalizeName(member.fullName),
        phoneEnc: encryptOptional(cipher, member.phone),
        emailEnc: encryptOptional(cipher, member.email),
        lastSyncedAt: now,
      })),
    ),
  );
  await inBatches(plan.updates, (batch) =>
    store.updateMany(
      batch.map(({ id, fullName, phone, email, reactivate }): MemberUpdateRecord => ({
        id,
        ...(fullName !== undefined && { fullName, fullNameSearch: normalizeName(fullName) }),
        ...(phone !== undefined && {
          phoneEnc: cipher.encrypt(phone),
          phoneIsManual: false as const,
        }),
        ...(email !== undefined && {
          emailEnc: cipher.encrypt(email),
          emailIsManual: false as const,
        }),
        ...(reactivate && { isActive: true as const }),
      })),
    ),
  );
  await inBatches(plan.archiveIds, (batch) => store.archiveMany(batch));
  await inBatches(plan.deleteIds, (batch) => store.deleteMany(batch));
  await inBatches(plan.presentIds, (batch) => store.markSynced(batch, now));
}

/** Muestra qué haría la importación (solo cantidades y problemas por línea), sin escribir nada. */
export async function previewMemberImport(
  deps: MemberImportDeps,
  content: string,
): Promise<MemberImportPreview> {
  const prepared = await prepare(deps, content);
  if ("status" in prepared) return prepared;
  return { status: "READY", summary: prepared.plan.summary, issues: prepared.issues };
}

/**
 * Importa el padrón (7.5 a 7.7): crea y actualiza por `churchUuid`, cifra los contactos, no pisa los
 * cargados a mano ni reemplaza un dato por vacío, y quita a quien ya no figura (se borra, o queda como
 * historial si tiene entrevistas). Se vuelve a calcular el plan al aplicar, así que es seguro repetirla:
 * si se corta a la mitad, volver a correrla completa lo que faltó.
 */
export async function applyMemberImport(
  deps: MemberImportDeps,
  content: string,
  { confirmLargeRemoval = false }: ApplyMemberImportOptions = {},
): Promise<MemberImportResult> {
  const prepared = await prepare(deps, content);
  if ("status" in prepared) return prepared;
  const { plan, issues } = prepared;
  if (plan.summary.largeRemoval && !confirmLargeRemoval) {
    return { status: "NEEDS_CONFIRMATION", summary: plan.summary, issues };
  }
  await execute(deps, plan);
  return { status: "APPLIED", summary: plan.summary, issues };
}
