import { MAX_SESSION_TOKEN_LENGTH, TIMING_DUMMY_PASSWORD } from "@/shared/constants/auth.constants";
import { MILLISECONDS_PER_MINUTE } from "@/shared/constants/time.constants";
import type { StaffRole } from "@/shared/constants/roles.constants";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  SESSION_TTL_HOURS,
} from "@/shared/constants/security.constants";
import { generateToken, hashToken } from "@/shared/crypto/opaque-token";
import type { PasswordHasher } from "@/shared/crypto/password-hasher";
import { logger } from "@/shared/logging/logger";
import { messages } from "@/shared/messages/messages.es";
import type { Clock } from "@/shared/time/clock";

const MINUTES_PER_HOUR = 60;

/** Un usuario del personal tal como se guarda. */
export interface StaffAccount {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  /** `null` hasta que la persona activa su cuenta. */
  passwordHash: string | null;
  isActive: boolean;
  failedLoginCount: number;
  lockedUntil: Date | null;
}

export interface SessionUser {
  staffUserId: string;
  role: StaffRole;
  displayName: string;
}

export interface StoredSession {
  expiresAt: Date;
  user: SessionUser & { isActive: boolean };
}

/** Lo que el inicio de sesión necesita de la base. */
export interface StaffAuthStore {
  findByUsername(username: string): Promise<StaffAccount | null>;
  /** Suma un intento fallido de forma atómica y devuelve el total. */
  registerFailedLogin(staffUserId: string): Promise<number>;
  /** Bloquea la cuenta hasta `until` y reinicia el contador, para que al vencer tenga intentos nuevos. */
  lockAccount(staffUserId: string, until: Date): Promise<void>;
  /** Un inicio de sesión correcto reinicia el contador y levanta cualquier bloqueo. */
  recordSuccessfulLogin(staffUserId: string): Promise<void>;
  createSession(session: {
    staffUserId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  findSession(tokenHash: string): Promise<StoredSession | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteSessionsOf(staffUserId: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<void>;
}

export interface StaffAuthDeps {
  store: StaffAuthStore;
  hasher: PasswordHasher;
  clock: Clock;
}

export type LoginResult =
  | { status: "LOGGED_IN"; token: string; expiresAt: Date; user: SessionUser }
  /** Usuario inexistente, desactivado o contraseña equivocada: no se distingue. */
  | { status: "INVALID_CREDENTIALS" }
  | { status: "LOCKED"; retryAfterMinutes: number }
  | { status: "NOT_ACTIVATED" };

export type LoginFailure = Exclude<LoginResult, { status: "LOGGED_IN" }>;

export interface StaffAuth {
  login(input: { username: string; password: string }): Promise<LoginResult>;
  /** Devuelve al usuario de una sesión vigente, o `null` si no existe, venció o el usuario está desactivado. */
  authenticate(token: string): Promise<SessionUser | null>;
  logout(token: string): Promise<void>;
  /** Cierra todas las sesiones de una persona (cambio de contraseña, baja, etc.). */
  invalidateAllSessions(staffUserId: string): Promise<void>;
}

/** El texto para mostrar cuando el inicio de sesión no fue posible. */
export function describeLoginFailure(failure: LoginFailure): string {
  switch (failure.status) {
    case "LOCKED":
      return messages.auth.locked(failure.retryAfterMinutes);
    case "NOT_ACTIVATED":
      return messages.auth.notActivated;
    case "INVALID_CREDENTIALS":
      return messages.auth.invalidCredentials;
  }
}

const normalizeUsername = (username: string): string => username.trim().toLowerCase();

export function createStaffAuth({ store, hasher, clock }: StaffAuthDeps): StaffAuth {
  // Se calcula una sola vez y solo si hace falta (bcrypt es lento a propósito).
  let dummyHash: Promise<string> | undefined;
  const equalizeTiming = async (password: string): Promise<void> => {
    dummyHash ??= hasher.hash(TIMING_DUMMY_PASSWORD);
    await hasher.verify(password, await dummyHash);
  };

  async function failedAttempt(account: StaffAccount, now: Date): Promise<LoginFailure> {
    const failures = await store.registerFailedLogin(account.id);
    if (failures < MAX_FAILED_LOGINS) return { status: "INVALID_CREDENTIALS" };
    await store.lockAccount(
      account.id,
      new Date(now.getTime() + LOCKOUT_MINUTES * MILLISECONDS_PER_MINUTE),
    );
    logger.warn("Cuenta bloqueada por intentos fallidos", { staffUserId: account.id });
    return { status: "LOCKED", retryAfterMinutes: LOCKOUT_MINUTES };
  }

  return {
    async login({ username, password }) {
      const now = clock.now();
      const account = await store.findByUsername(normalizeUsername(username));
      if (account === null || !account.isActive) {
        await equalizeTiming(password);
        return { status: "INVALID_CREDENTIALS" };
      }
      if (account.passwordHash === null) return { status: "NOT_ACTIVATED" };
      if (account.lockedUntil !== null && account.lockedUntil.getTime() > now.getTime()) {
        const remaining = account.lockedUntil.getTime() - now.getTime();
        return {
          status: "LOCKED",
          retryAfterMinutes: Math.max(1, Math.ceil(remaining / MILLISECONDS_PER_MINUTE)),
        };
      }
      if (!(await hasher.verify(password, account.passwordHash)))
        return failedAttempt(account, now);

      await store.recordSuccessfulLogin(account.id);
      await store.deleteExpiredSessions(now);
      const { token, tokenHash } = generateToken();
      const expiresAt = new Date(
        now.getTime() + SESSION_TTL_HOURS * MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE,
      );
      await store.createSession({ staffUserId: account.id, tokenHash, expiresAt });
      return {
        status: "LOGGED_IN",
        token,
        expiresAt,
        user: { staffUserId: account.id, role: account.role, displayName: account.displayName },
      };
    },

    async authenticate(token) {
      if (token === "" || token.length > MAX_SESSION_TOKEN_LENGTH) return null;
      const tokenHash = hashToken(token);
      const session = await store.findSession(tokenHash);
      if (session === null) return null;
      if (session.expiresAt.getTime() <= clock.now().getTime()) {
        await store.deleteSession(tokenHash);
        return null;
      }
      if (!session.user.isActive) return null;
      const { staffUserId, role, displayName } = session.user;
      return { staffUserId, role, displayName };
    },

    async logout(token) {
      if (token === "" || token.length > MAX_SESSION_TOKEN_LENGTH) return;
      await store.deleteSession(hashToken(token));
    },

    async invalidateAllSessions(staffUserId) {
      await store.deleteSessionsOf(staffUserId);
    },
  };
}
