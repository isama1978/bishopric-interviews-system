import { decryptOptional, encryptOptional } from "@/shared/crypto/optional-cipher";
import type { TextCipher } from "@/shared/crypto/text-cipher";
import { manualPhoneSchema } from "../domain/member-phone";

/** Lo único que la edición del teléfono necesita de la base. */
export interface MemberContactStore {
  find(memberId: string): Promise<{
    id: string;
    fullName: string;
    phoneEnc: string | null;
    isActive: boolean;
  } | null>;
  /** Guarda el teléfono cifrado y la marca «a mano». Devuelve `false` si no existe o no está activo. */
  setPhone(memberId: string, phoneEnc: string | null, isManual: boolean): Promise<boolean>;
}

export interface MemberContactDeps {
  store: MemberContactStore;
  cipher: TextCipher;
}

export interface MemberPhoneView {
  id: string;
  fullName: string;
  phone: string | null;
}

export type UpdatePhoneResult =
  | { status: "SAVED"; phone: string | null }
  | { status: "INVALID"; message: string }
  | { status: "NOT_FOUND" };

/** El miembro con su teléfono descifrado, para precargar el formulario. `null` si no existe o ya no está activo. */
export async function getMemberPhoneView(
  deps: MemberContactDeps,
  memberId: string,
): Promise<MemberPhoneView | null> {
  const member = await deps.store.find(memberId);
  if (member === null || !member.isActive) return null;
  return {
    id: member.id,
    fullName: member.fullName,
    phone: decryptOptional(deps.cipher, member.phoneEnc),
  };
}

/**
 * Carga o corrige el teléfono a mano (7.11). Si queda con un valor, se marca como cargado a mano
 * para que la importación no lo pise; si se deja vacío, se borra y la marca vuelve a falso.
 */
export async function updateMemberPhone(
  deps: MemberContactDeps,
  memberId: string,
  rawPhone: unknown,
): Promise<UpdatePhoneResult> {
  const parsed = manualPhoneSchema.safeParse(rawPhone);
  if (!parsed.success) {
    return { status: "INVALID", message: parsed.error.issues[0]?.message ?? "" };
  }
  const phone = parsed.data;
  const saved = await deps.store.setPhone(
    memberId,
    encryptOptional(deps.cipher, phone),
    phone !== null,
  );
  return saved ? { status: "SAVED", phone } : { status: "NOT_FOUND" };
}
