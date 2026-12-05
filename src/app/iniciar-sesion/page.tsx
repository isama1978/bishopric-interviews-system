import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/app/_components/login-form";
import { getSessionUser } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { AuthLayout } from "@/shared/ui/auth-layout";

export const metadata: Metadata = { title: messages.auth.login.title };

/** Si ya hay una sesión abierta, no tiene sentido mostrar el formulario: va al panel. */
async function RedirectIfSignedIn() {
  if ((await getSessionUser()) !== null) redirect(ROUTES.panel);
  return null;
}

/** El aviso que aparece después de elegir la contraseña (`?activada=1`). */
async function ActivatedNotice({ searchParams }: { searchParams: Promise<{ activada?: string }> }) {
  const { activada } = await searchParams;
  return activada === undefined ? null : (
    <Alert tone="success">{messages.auth.login.activated}</Alert>
  );
}

// El marco y el formulario son estáticos y salen al instante; lo que depende del pedido va en Suspense.
export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ activada?: string }>;
}) {
  return (
    <AuthLayout title={messages.auth.login.title}>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
        <ActivatedNotice searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </AuthLayout>
  );
}
