import { z } from "zod";
import { MAX_PHONE_LENGTH } from "@/shared/constants/import.constants";
import { messages } from "@/shared/messages/messages.es";

const text = messages.members.phone;

export const MIN_PHONE_DIGITS = 8;
export const MAX_PHONE_DIGITS = 15;

/** Dígitos, espacios, guiones, puntos y paréntesis; el «+» solo al principio. */
const ALLOWED_CHARACTERS = /^\+?[\d\s().-]+$/;

const digitCount = (value: string): number => value.replace(/\D/g, "").length;

/**
 * Teléfono cargado a mano por el personal. Se guarda como se escribió (sin los espacios de los
 * extremos); vacío significa «borrar el teléfono» y da `null`. Hace falta una cantidad razonable de
 * dígitos para que después se pueda armar el enlace de WhatsApp.
 */
export const manualPhoneSchema = z
  .string({ error: text.invalid })
  .trim()
  .max(MAX_PHONE_LENGTH, { error: messages.memberImport.phoneTooLong(MAX_PHONE_LENGTH) })
  .refine((value) => value === "" || ALLOWED_CHARACTERS.test(value), { error: text.invalidChars })
  .refine((value) => value === "" || digitCount(value) >= MIN_PHONE_DIGITS, {
    error: text.tooFewDigits(MIN_PHONE_DIGITS),
  })
  .refine((value) => value === "" || digitCount(value) <= MAX_PHONE_DIGITS, {
    error: text.tooManyDigits(MAX_PHONE_DIGITS),
  })
  .transform((value) => (value === "" ? null : value));
