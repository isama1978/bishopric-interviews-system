"use server";

import { redirect } from "next/navigation";
import { getStaffTokenDeps } from "@/composition-root";
import { ACTIVATED_QUERY, ROUTES } from "@/shared/constants/routes";
import { runAction } from "@/shared/http/error-handling";
import { messages } from "@/shared/messages/messages.es";
import { completeStaffToken } from "../application/staff-tokens";
import type { FormState } from "./form-state";
import { describeTokenFailure } from "./token-messages";

/** Elegir la contraseña con un enlace de activación o de restablecimiento. El token llega en un campo oculto del formulario. */
export async function completeTokenAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  if (password !== String(formData.get("confirmPassword") ?? ""))
    return { message: messages.auth.token.mismatch };

  const outcome = await runAction(() =>
    completeStaffToken(getStaffTokenDeps(), { token, password }),
  );
  if (!outcome.ok) return { message: outcome.error.message };
  const result = outcome.data;
  if (result.status === "DONE") redirect(`${ROUTES.login}?${ACTIVATED_QUERY}`);
  if (result.status === "INVALID_PASSWORD") return { message: result.message };
  return { message: describeTokenFailure(result), blocked: true };
}
