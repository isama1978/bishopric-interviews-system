import { STAFF_ROLES, type StaffRole } from "@/shared/constants/roles.constants";
import { ForbiddenError, NotAuthenticatedError } from "@/shared/errors/access.errors";

/** Todo lo que el personal puede hacer, en un solo lugar. Se agrega una entrada por cada acción nueva. */
export const PERMISSIONS = {
  VIEW_INTERVIEWS: "VIEW_INTERVIEWS",
  VIEW_STATS: "VIEW_STATS",
  /** Calendario, categorías, campos del formulario, banners y tema. */
  CONFIGURE_SYSTEM: "CONFIGURE_SYSTEM",
  /** Cantidad de entrevistas del día y minutos de las entrevistas de un líder. */
  SET_LEADER_LIMITS: "SET_LEADER_LIMITS",
  MANAGE_COUNSELORS: "MANAGE_COUNSELORS",
  REPLACE_SECRETARY: "REPLACE_SECRETARY",
  REPLACE_PRINCIPAL: "REPLACE_PRINCIPAL",
  IMPORT_MEMBERS: "IMPORT_MEMBERS",
  EDIT_MEMBER_CONTACT: "EDIT_MEMBER_CONTACT",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** ALL: sobre todo. OWN: solo sobre lo propio (por ejemplo, un consejero con sus citas). */
export type Scope = "ALL" | "OWN";

const R = STAFF_ROLES;

/**
 * Matriz de roles (sección 2 del documento técnico). El tipo `Record<Permission, ...>` obliga a que
 * toda acción nueva diga qué roles pueden hacerla: si falta una, no compila. Lo que no figura, está
 * prohibido.
 */
const ACCESS: Record<Permission, Partial<Record<StaffRole, Scope>>> = {
  VIEW_INTERVIEWS: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL", [R.COUNSELOR]: "OWN" },
  VIEW_STATS: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL" },
  CONFIGURE_SYSTEM: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL" },
  SET_LEADER_LIMITS: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL", [R.COUNSELOR]: "OWN" },
  MANAGE_COUNSELORS: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL" },
  REPLACE_SECRETARY: { [R.PRINCIPAL]: "ALL" },
  REPLACE_PRINCIPAL: { [R.SECRETARY]: "ALL" },
  IMPORT_MEMBERS: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL" },
  EDIT_MEMBER_CONTACT: { [R.PRINCIPAL]: "ALL", [R.SECRETARY]: "ALL" },
};

/** Qué permiso hace falta para crear, cambiar o dar de baja a un usuario de cada rol (8.12). */
const MANAGE_STAFF_PERMISSION: Record<StaffRole, Permission> = {
  [R.PRINCIPAL]: PERMISSIONS.REPLACE_PRINCIPAL, // solo lo cambia el secretario
  [R.SECRETARY]: PERMISSIONS.REPLACE_SECRETARY, // solo lo cambia el obispo
  [R.COUNSELOR]: PERMISSIONS.MANAGE_COUNSELORS, // los dos
};

/** Quién está actuando: sale de la sesión, nunca de lo que mande el navegador. */
export interface Actor {
  staffUserId: string;
  role: StaffRole;
}

/** Sobre qué se actúa, cuando importa de quién es (para los permisos de alcance propio). */
export interface Resource {
  ownerStaffUserId: string;
}

/** Alcance con que un rol tiene un permiso, o `null` si no lo tiene. Sirve para filtrar listados. */
export function permissionScope(role: StaffRole, permission: Permission): Scope | null {
  return ACCESS[permission][role] ?? null;
}

/**
 * ¿Puede este usuario hacer esto? Con alcance propio solo si el recurso es suyo; si no se indica el
 * recurso, no se concede (para un listado, usá `permissionScope` y filtrá).
 */
export function can(actor: Actor, permission: Permission, resource?: Resource): boolean {
  const scope = permissionScope(actor.role, permission);
  if (scope === null) return false;
  if (scope === "ALL") return true;
  return resource !== undefined && resource.ownerStaffUserId === actor.staffUserId;
}

/** Cada guarda del servidor empieza por acá: sin sesión es «no autenticado»; con sesión sin permiso, «prohibido». */
export function assertCan(
  actor: Actor | null,
  permission: Permission,
  resource?: Resource,
): asserts actor is Actor {
  if (actor === null) throw new NotAuthenticatedError();
  if (!can(actor, permission, resource)) throw new ForbiddenError();
}

/** ¿Puede este usuario crear, cambiar o dar de baja a alguien con ese rol? */
export function canManageRole(actor: Actor, targetRole: StaffRole): boolean {
  return can(actor, MANAGE_STAFF_PERMISSION[targetRole]);
}
