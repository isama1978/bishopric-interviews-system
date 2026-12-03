import { LARGE_REMOVAL_MIN_COUNT, LARGE_REMOVAL_RATIO } from "@/shared/constants/import.constants";
import type { MemberCsvRow } from "./member-csv";

/** Un miembro ya guardado, con sus contactos descifrados (solo en memoria, para comparar). */
export interface ExistingMemberView {
  id: string;
  churchUuid: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  phoneIsManual: boolean;
  emailIsManual: boolean;
  isActive: boolean;
  /** Tiene entrevistas (aunque sean viejas o canceladas): no se puede borrar sin perder el historial. */
  hasInterviews: boolean;
}

export interface NewMemberPlan {
  churchUuid: string;
  fullName: string;
  phone: string | null;
  email: string | null;
}

/** Solo trae lo que cambia. Un teléfono o correo nuevo del listado deja su marca de «cargado a mano» en falso. */
export interface MemberUpdatePlan {
  id: string;
  fullName?: string;
  phone?: string;
  email?: string;
  reactivate?: true;
}

/** Resumen sin datos personales: solo cantidades. */
export interface MemberImportSummary {
  totalRows: number;
  /** Filas que no se importan (con errores o con identificador repetido). */
  skippedRows: number;
  created: number;
  nameChanges: number;
  phoneChanges: number;
  emailChanges: number;
  /** Teléfonos o correos del listado que difieren de uno cargado a mano: no se pisan. */
  contactConflicts: number;
  reactivated: number;
  unchanged: number;
  /** Miembros que ya no figuran y no tienen entrevistas: se borran. */
  deleted: number;
  /** Miembros que ya no figuran pero tienen entrevistas: quedan solo como historial, sin contactos. */
  archived: number;
  /** Faltan muchos miembros activos: puede ser un archivo incompleto. Hace falta confirmar aparte. */
  largeRemoval: boolean;
}

export interface MemberImportPlan {
  creates: NewMemberPlan[];
  updates: MemberUpdatePlan[];
  /** Miembros ya guardados que figuran en el archivo (se les actualiza la fecha de sincronización). */
  presentIds: string[];
  deleteIds: string[];
  archiveIds: string[];
  summary: MemberImportSummary;
}

export interface PlanMemberImportInput {
  rows: readonly MemberCsvRow[];
  /** Identificadores válidos que figuran en el archivo, aunque su fila se haya descartado. Nadie de acá se da de baja. */
  presentUuids: ReadonlySet<string>;
  totalRows: number;
  existing: readonly ExistingMemberView[];
}

type ContactDecision = "KEEP" | "SET" | "CONFLICT";

const digitsOf = (value: string): string => value.replace(/\D/g, "");

/** Mismo teléfono aunque cambie el formato ("+54 9 351 000-0001" y "+5493510000001"). */
function samePhone(a: string, b: string): boolean {
  const digits = digitsOf(a);
  return a === b || (digits !== "" && digits === digitsOf(b));
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Qué hacer con un contacto:
 * - el listado no trae dato: no se toca (nunca se reemplaza por vacío);
 * - el miembro no tenía: se guarda el del listado;
 * - son iguales: no se toca;
 * - son distintos: si el actual se cargó a mano, no se pisa y se cuenta como conflicto; si no, se actualiza.
 */
function decideContact(
  current: string | null,
  incoming: string | null,
  isManual: boolean,
  same: (a: string, b: string) => boolean,
): ContactDecision {
  if (incoming === null) return "KEEP";
  if (current === null) return "SET";
  if (same(current, incoming)) return "KEEP";
  return isManual ? "CONFLICT" : "SET";
}

/** Ya está como corresponde a alguien que se fue: inactivo y sin contactos. */
function isAlreadyArchived(member: ExistingMemberView): boolean {
  return (
    !member.isActive &&
    member.phone === null &&
    member.email === null &&
    !member.phoneIsManual &&
    !member.emailIsManual
  );
}

function isLargeRemoval(activeBefore: number, activeAbsent: number): boolean {
  return (
    activeAbsent >= LARGE_REMOVAL_MIN_COUNT && activeAbsent > activeBefore * LARGE_REMOVAL_RATIO
  );
}

/**
 * Compara el listado con lo guardado y arma el plan de la importación (7.5, 7.6). No escribe nada.
 *
 * Altas y cambios: por `churchUuid`. Bajas: quien ya no figura en el listado se mudó, así que no se
 * conserva en el padrón: sin entrevistas se borra; con entrevistas queda solo como historial
 * (inactivo y sin contactos). Nadie que figure en `presentUuids` se da de baja.
 */
export function planMemberImport({
  rows,
  presentUuids,
  totalRows,
  existing,
}: PlanMemberImportInput): MemberImportPlan {
  const byUuid = new Map(existing.map((member) => [member.churchUuid, member]));
  const plan: MemberImportPlan = {
    creates: [],
    updates: [],
    presentIds: [],
    deleteIds: [],
    archiveIds: [],
    summary: {
      totalRows,
      skippedRows: totalRows - rows.length,
      created: 0,
      nameChanges: 0,
      phoneChanges: 0,
      emailChanges: 0,
      contactConflicts: 0,
      reactivated: 0,
      unchanged: 0,
      deleted: 0,
      archived: 0,
      largeRemoval: false,
    },
  };
  const { summary } = plan;

  for (const row of rows) {
    const member = byUuid.get(row.uuid);
    if (member === undefined) {
      plan.creates.push({
        churchUuid: row.uuid,
        fullName: row.fullName,
        phone: row.phone,
        email: row.email,
      });
      continue;
    }
    plan.presentIds.push(member.id);
    const update: MemberUpdatePlan = { id: member.id };
    if (row.fullName !== member.fullName) {
      update.fullName = row.fullName;
      summary.nameChanges += 1;
    }
    const phone = decideContact(member.phone, row.phone, member.phoneIsManual, samePhone);
    if (phone === "SET" && row.phone !== null) {
      update.phone = row.phone;
      summary.phoneChanges += 1;
    }
    const email = decideContact(member.email, row.email, member.emailIsManual, sameEmail);
    if (email === "SET" && row.email !== null) {
      update.email = row.email;
      summary.emailChanges += 1;
    }
    summary.contactConflicts += Number(phone === "CONFLICT") + Number(email === "CONFLICT");
    if (!member.isActive) {
      update.reactivate = true;
      summary.reactivated += 1;
    }
    if (Object.keys(update).length > 1) plan.updates.push(update);
    else summary.unchanged += 1;
  }

  const absent = existing.filter((member) => !presentUuids.has(member.churchUuid));
  for (const member of absent) {
    if (!member.hasInterviews) plan.deleteIds.push(member.id);
    else if (!isAlreadyArchived(member)) plan.archiveIds.push(member.id);
  }
  summary.created = plan.creates.length;
  summary.deleted = plan.deleteIds.length;
  summary.archived = plan.archiveIds.length;
  summary.largeRemoval = isLargeRemoval(
    existing.filter((member) => member.isActive).length,
    absent.filter((member) => member.isActive).length,
  );
  return plan;
}
