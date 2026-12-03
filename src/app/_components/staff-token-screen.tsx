import Link from "next/link";
import { getStaffTokenDeps } from "@/composition-root";
import { checkStaffToken } from "@/modules/auth/application/staff-tokens";
import { describeTokenFailure } from "@/modules/auth/interfaces/token-messages";
import { STAFF_TOKEN_PURPOSES } from "@/shared/constants/auth.constants";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { AuthLayout } from "@/shared/ui/auth-layout";
import { TokenForm } from "./token-form";

const text = messages.auth.token;

/** Pantalla de un enlace del personal: muestra el formulario si sirve, o explica por qué ya no. */
export async function StaffTokenScreen({ token }: { token: string }) {
  const check = await checkStaffToken(getStaffTokenDeps(), token);
  if (check.status !== "VALID") {
    return (
      <AuthLayout title={text.activateTitle}>
        <Alert tone="warning">{describeTokenFailure(check)}</Alert>
        <Link href={ROUTES.login} className="inline-block font-semibold">
          {text.backToLogin}
        </Link>
      </AuthLayout>
    );
  }
  const isReset = check.purpose === STAFF_TOKEN_PURPOSES.PASSWORD_RESET;
  return (
    <AuthLayout title={isReset ? text.resetTitle : text.activateTitle}>
      <p>
        <strong className="text-strong">{text.greeting(check.displayName)}</strong>{" "}
        {isReset ? text.resetIntro : text.activateIntro}
      </p>
      <TokenForm token={token} />
    </AuthLayout>
  );
}
