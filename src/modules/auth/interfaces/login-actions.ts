"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getStaffAuth } from "@/composition-root";
import { ROUTES } from "@/shared/constants/routes";
import { runAction } from "@/shared/http/error-handling";
import { messages } from "@/shared/messages/messages.es";
import { describeLoginFailure } from "../application/staff-auth";
import {
  clearSessionCookie,
  readSessionToken,
  setSessionCookie,
} from "../infrastructure/session-cookie";
import type { FormState } from "./form-state";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

/** Inicio de sesión. Funciona también sin JavaScript (el formulario se envía igual). */
export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  const username =
    typeof formData.get("username") === "string" ? String(formData.get("username")) : "";
  if (!parsed.success) return { message: messages.auth.credentialsRequired, username };

  const outcome = await runAction(() => getStaffAuth().login(parsed.data));
  if (!outcome.ok) return { message: outcome.error.message, username };
  if (outcome.data.status !== "LOGGED_IN")
    return { message: describeLoginFailure(outcome.data), username };

  await setSessionCookie(outcome.data.token, outcome.data.expiresAt);
  redirect(ROUTES.panel);
}

/** Cierra la sesión en el servidor y borra la cookie, aunque la base no responda. */
export async function logoutAction(): Promise<void> {
  try {
    const token = await readSessionToken();
    if (token !== null) await getStaffAuth().logout(token);
  } finally {
    await clearSessionCookie();
  }
  redirect(ROUTES.login);
}
