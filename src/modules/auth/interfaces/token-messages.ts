import { messages } from "@/shared/messages/messages.es";
import type { StaffTokenCheck } from "../application/staff-tokens";

/** El texto para mostrar cuando un enlace ya no sirve. */
export function describeTokenFailure(
  failure: Exclude<StaffTokenCheck, { status: "VALID" }>,
): string {
  const text = messages.auth.token;
  if (failure.status === "EXPIRED") return text.expired;
  if (failure.status === "USED") return text.used;
  return text.invalid;
}
