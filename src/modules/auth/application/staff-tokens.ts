import {
  STAFF_TOKEN_PATHS,
  STAFF_TOKEN_PURPOSES,
  type StaffTokenPurpose,
} from "@/shared/constants/auth.constants";
import { MILLISECONDS_PER_MINUTE } from "@/shared/constants/time.constants";
import {
  ACTIVATION_TOKEN_TTL_HOURS,
  PASSWORD_RESET_TOKEN_TTL_HOURS,
} from "@/shared/constants/security.constants";
import { generateToken, hashToken } from "@/shared/crypto/opaque-token";
import type { PasswordHasher } from "@/shared/crypto/password-hasher";
import type { Clock } from "@/shared/time/clock";
import { passwordSchema } from "@/shared/validation";

const MINUTES_PER_HOUR = 60;
const MAX_TOKEN_LENGTH = 128;

export interface StaffTokenUser {
  id: string;
  username: string;
  displayName: string;
  isActive: boolean;
  /** `false` hasta que la persona activa su cuenta. */
  hasPassword: boolean;
}

export interface StoredStaffToken {
  id: string;
  purpose: StaffTokenPurpose;
  expiresAt: Date;
  usedAt: Date | null;
  user: StaffTokenUser;
}

/** Lo que los enlaces del personal necesitan de la base. */
export interface StaffTokenStore {
  findUserById(staffUserId: string): Promise<StaffTokenUser | null>;
  findUserByUsername(username: string): Promise<StaffTokenUser | null>;
  /** Deja sin efecto los enlaces anteriores y sin usar del mismo tipo: solo vale el último. */
  invalidatePendingTokens(
    staffUserId: string,
    purpose: StaffTokenPurpose,
    now: Date,
  ): Promise<void>;
  createToken(token: {
    staffUserId: string;
    purpose: StaffTokenPurpose;
    tokenHash: string;
    expiresAt: Date;
    issuedById: string | null;
  }): Promise<void>;
  findToken(tokenHash: string): Promise<StoredStaffToken | null>;
  /**
   * Todo junto y de una sola vez: consume el enlace (si sigue sin usar y vigente), guarda la
   * contraseña, levanta cualquier bloqueo y cierra las sesiones abiertas de esa persona.
   * Devuelve `false` si otro pedido lo consumió antes.
   */
  completeWithPassword(input: {
    tokenId: string;
    staffUserId: string;
    passwordHash: string;
    now: Date;
  }): Promise<boolean>;
}

export interface StaffTokenDeps {
  store: StaffTokenStore;
  hasher: PasswordHasher;
  clock: Clock;
}

export type IssueLinkTarget = { username: string } | { staffUserId: string };

export type IssueLinkResult =
  | {
      status: "ISSUED";
      /** Se entrega una sola vez; en la base solo queda su hash. */
      token: string;
      purpose: StaffTokenPurpose;
      expiresAt: Date;
      user: Pick<StaffTokenUser, "id" | "username" | "displayName">;
    }
  | { status: "USER_NOT_FOUND" }
  | { status: "USER_INACTIVE" };

export type StaffTokenCheck =
  | { status: "VALID"; purpose: StaffTokenPurpose; displayName: string }
  | { status: "EXPIRED" }
  | { status: "USED" }
  /** No existe o la persona fue dada de baja: no se distingue. */
  | { status: "INVALID" };

export type CompleteTokenResult =
  | { status: "DONE"; purpose: StaffTokenPurpose }
  /** La contraseña no cumple las reglas; `message` es el texto para mostrar. El enlace sigue valiendo. */
  | { status: "INVALID_PASSWORD"; message: string }
  | Exclude<StaffTokenCheck, { status: "VALID" }>;

const TTL_HOURS: Record<StaffTokenPurpose, number> = {
  ACTIVATION: ACTIVATION_TOKEN_TTL_HOURS,
  PASSWORD_RESET: PASSWORD_RESET_TOKEN_TTL_HOURS,
};

/** La dirección completa del enlace que se le manda a la persona. */
export function buildStaffLink(baseUrl: string, purpose: StaffTokenPurpose, token: string): string {
  return `${baseUrl}${STAFF_TOKEN_PATHS[purpose]}/${token}`;
}

const normalizeUsername = (username: string): string => username.trim().toLowerCase();

/**
 * Emite el enlace de una persona del personal: de activación si todavía no tiene contraseña, y de
 * restablecimiento si ya la tiene (por ejemplo, si la olvidó). Un enlace nuevo deja sin efecto los
 * anteriores del mismo tipo. Quién tiene permiso para pedirlo lo comprueba quien llama.
 */
export async function issueStaffLink(
  { store, clock }: StaffTokenDeps,
  target: IssueLinkTarget,
  issuedById: string | null,
): Promise<IssueLinkResult> {
  const user =
    "username" in target
      ? await store.findUserByUsername(normalizeUsername(target.username))
      : await store.findUserById(target.staffUserId);
  if (user === null) return { status: "USER_NOT_FOUND" };
  if (!user.isActive) return { status: "USER_INACTIVE" };

  const now = clock.now();
  const purpose = user.hasPassword
    ? STAFF_TOKEN_PURPOSES.PASSWORD_RESET
    : STAFF_TOKEN_PURPOSES.ACTIVATION;
  const expiresAt = new Date(
    now.getTime() + TTL_HOURS[purpose] * MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE,
  );
  const { token, tokenHash } = generateToken();
  await store.invalidatePendingTokens(user.id, purpose, now);
  await store.createToken({ staffUserId: user.id, purpose, tokenHash, expiresAt, issuedById });
  return {
    status: "ISSUED",
    token,
    purpose,
    expiresAt,
    user: { id: user.id, username: user.username, displayName: user.displayName },
  };
}

async function lookup(
  { store, clock }: StaffTokenDeps,
  token: string,
): Promise<
  { stored: StoredStaffToken } | { failure: Exclude<StaffTokenCheck, { status: "VALID" }> }
> {
  if (token === "" || token.length > MAX_TOKEN_LENGTH) return { failure: { status: "INVALID" } };
  const stored = await store.findToken(hashToken(token));
  if (stored === null || !stored.user.isActive) return { failure: { status: "INVALID" } };
  if (stored.usedAt !== null) return { failure: { status: "USED" } };
  if (stored.expiresAt.getTime() <= clock.now().getTime())
    return { failure: { status: "EXPIRED" } };
  return { stored };
}

/** Para mostrar la pantalla correcta (o un aviso claro) antes de pedir la contraseña. No cambia nada. */
export async function checkStaffToken(
  deps: StaffTokenDeps,
  token: string,
): Promise<StaffTokenCheck> {
  const found = await lookup(deps, token);
  if ("failure" in found) return found.failure;
  return {
    status: "VALID",
    purpose: found.stored.purpose,
    displayName: found.stored.user.displayName,
  };
}

/**
 * Usa el enlace para elegir la contraseña (activación o restablecimiento). Se comprueba primero el
 * enlace y recién después la contraseña, así un enlace inválido no gasta el cálculo de bcrypt. No
 * inicia sesión: la persona entra después con su contraseña nueva.
 */
export async function completeStaffToken(
  deps: StaffTokenDeps,
  { token, password }: { token: string; password: string },
): Promise<CompleteTokenResult> {
  const found = await lookup(deps, token);
  if ("failure" in found) return found.failure;
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success)
    return { status: "INVALID_PASSWORD", message: parsed.error.issues[0]?.message ?? "" };

  const { stored } = found;
  const passwordHash = await deps.hasher.hash(parsed.data);
  const consumed = await deps.store.completeWithPassword({
    tokenId: stored.id,
    staffUserId: stored.user.id,
    passwordHash,
    now: deps.clock.now(),
  });
  return consumed ? { status: "DONE", purpose: stored.purpose } : { status: "USED" };
}
