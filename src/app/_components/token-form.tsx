"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/modules/auth/interfaces/form-state";
import { completeTokenAction } from "@/modules/auth/interfaces/staff-token-actions";
import { MIN_PASSWORD_LENGTH } from "@/shared/constants/auth.constants";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

const INITIAL: FormState = { message: null };
const text = messages.auth.token;

/** Formulario para elegir la contraseña con un enlace de activación o de restablecimiento. */
export function TokenForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(completeTokenAction, INITIAL);
  if (state.blocked) {
    return (
      <div className="space-y-4">
        <Alert tone="warning">{state.message}</Alert>
        <Link href={ROUTES.login} className="inline-block font-semibold">
          {text.backToLogin}
        </Link>
      </div>
    );
  }
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.message && <Alert tone="danger">{state.message}</Alert>}
      <TextField
        name="password"
        label={text.password}
        type="password"
        autoComplete="new-password"
        hint={text.passwordHint(MIN_PASSWORD_LENGTH)}
        required
        minLength={MIN_PASSWORD_LENGTH}
      />
      <TextField
        name="confirmPassword"
        label={text.confirm}
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
      />
      <Button type="submit" pending={pending} pendingLabel="Guardando…" className="w-full">
        {text.submit}
      </Button>
    </form>
  );
}
