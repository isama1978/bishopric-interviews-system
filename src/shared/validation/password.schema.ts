import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "@/shared/constants/auth.constants";
import { BCRYPT_MAX_PASSWORD_BYTES } from "@/shared/constants/security.constants";
import { messages } from "@/shared/messages/messages.es";

const textEncoder = new TextEncoder();

/** bcrypt solo mira los primeros 72 BYTES (no caracteres): una `ñ` o un emoji ocupan más de uno. */
export function isPasswordWithinByteLimit(password: string): boolean {
  return textEncoder.encode(password).length <= BCRYPT_MAX_PASSWORD_BYTES;
}

/** Contraseña nueva del personal: al menos 10 caracteres y no más de 72 bytes. */
export const passwordSchema = z
  .string({ error: messages.validation.required })
  .min(MIN_PASSWORD_LENGTH, { error: messages.validation.tooShort(MIN_PASSWORD_LENGTH) })
  .refine(isPasswordWithinByteLimit, { error: messages.validation.passwordTooLong });
