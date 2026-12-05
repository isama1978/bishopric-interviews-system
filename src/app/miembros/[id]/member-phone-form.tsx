"use client";

import { useActionState } from "react";
import { PhoneStatusBadge } from "@/app/_components/phone-status-badge";
import { updateMemberPhoneAction } from "@/modules/members/interfaces/member-actions";
import type { PhoneFormState } from "@/modules/members/interfaces/member-form-state";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

const text = messages.members.phone;

/** Muestra si el miembro tiene teléfono y permite cargarlo, corregirlo o borrarlo (7.11 y 7.12). */
export function MemberPhoneForm({
  memberId,
  initialPhone,
}: {
  memberId: string;
  initialPhone: string | null;
}) {
  const [state, formAction, pending] = useActionState<PhoneFormState, FormData>(
    updateMemberPhoneAction,
    { status: "idle", message: null, typed: null, saved: initialPhone ?? "" },
  );
  const hasPhone = state.saved !== "";
  return (
    <div className="space-y-4">
      <PhoneStatusBadge hasPhone={hasPhone} />
      {!hasPhone && <Alert tone="warning">{text.missingWarning}</Alert>}
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="memberId" value={memberId} />
        {state.message && (
          <Alert tone={state.status === "saved" ? "success" : "danger"}>{state.message}</Alert>
        )}
        {/* La clave hace que el campo se vuelva a armar con lo último escrito (React vacía el formulario tras enviarlo). */}
        <TextField
          key={state.typed ?? "initial"}
          name="phone"
          label={text.label}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          defaultValue={state.typed ?? state.saved}
          hint={text.hint}
        />
        <Button type="submit" pending={pending} pendingLabel={text.saving}>
          {text.save}
        </Button>
      </form>
    </div>
  );
}
