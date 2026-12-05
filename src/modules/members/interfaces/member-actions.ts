"use server";

import { getMemberContactDeps, getMemberSearchDeps, getStaffAuth } from "@/composition-root";
import { PERMISSIONS } from "@/modules/auth/domain/permissions";
import { requireActor } from "@/modules/auth/infrastructure/current-actor";
import { runAction } from "@/shared/http/error-handling";
import { messages } from "@/shared/messages/messages.es";
import { cuidSchema } from "@/shared/validation";
import { updateMemberPhone } from "../application/member-contact";
import { searchMembers } from "../application/member-search";
import type { MemberSearchResponse, PhoneFormState } from "./member-form-state";

const text = messages.members.phone;

/** Búsqueda por nombre para el autocompletado. Nunca devuelve teléfonos ni correos. */
export async function searchMembersAction(query: string): Promise<MemberSearchResponse> {
  const outcome = await runAction(async () => {
    await requireActor(getStaffAuth(), PERMISSIONS.EDIT_MEMBER_CONTACT);
    return searchMembers(getMemberSearchDeps(), query);
  });
  return outcome.ok
    ? { items: outcome.data, message: null }
    : { items: [], message: outcome.error.message };
}

/** Guarda (o borra, si va vacío) el teléfono de un miembro. El miembro llega en un campo oculto. */
export async function updateMemberPhoneAction(
  previous: PhoneFormState,
  formData: FormData,
): Promise<PhoneFormState> {
  const rawPhone = formData.get("phone");
  const typed = typeof rawPhone === "string" ? rawPhone : "";
  const fail = (message: string): PhoneFormState => ({
    ...previous,
    status: "error",
    message,
    typed,
  });

  const memberId = cuidSchema.safeParse(formData.get("memberId"));
  if (!memberId.success) return fail(messages.errors.notFound);

  const outcome = await runAction(async () => {
    await requireActor(getStaffAuth(), PERMISSIONS.EDIT_MEMBER_CONTACT);
    return updateMemberPhone(getMemberContactDeps(), memberId.data, typed);
  });
  if (!outcome.ok) return fail(outcome.error.message);
  const result = outcome.data;
  if (result.status === "INVALID") return fail(result.message);
  if (result.status === "NOT_FOUND") return fail(messages.errors.notFound);

  const saved = result.phone ?? "";
  return {
    status: "saved",
    message: result.phone === null ? text.cleared : text.saved,
    typed: saved,
    saved,
  };
}
