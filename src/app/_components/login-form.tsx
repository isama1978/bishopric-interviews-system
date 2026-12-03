"use client";

import { useActionState } from "react";
import { loginAction } from "@/modules/auth/interfaces/login-actions";
import type { FormState } from "@/modules/auth/interfaces/form-state";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

const INITIAL: FormState = { message: null };
const text = messages.auth.login;

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);
  return (
    <form action={formAction} className="space-y-4">
      {state.message && <Alert tone="danger">{state.message}</Alert>}
      <TextField
        name="username"
        label={text.username}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        defaultValue={state.username}
      />
      <TextField
        name="password"
        label={text.password}
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" pending={pending} pendingLabel="Entrando…" className="w-full">
        {text.submit}
      </Button>
    </form>
  );
}
