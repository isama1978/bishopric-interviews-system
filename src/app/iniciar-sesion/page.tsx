import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/app/_components/login-form";
import { getSessionUser } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { AuthLayout } from "@/shared/ui/auth-layout";

export const metadata: Metadata = { title: messages.auth.login.title };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ activada?: string }>;
}) {
  if ((await getSessionUser()) !== null) redirect(ROUTES.panel);
  const { activada } = await searchParams;
  return (
    <AuthLayout title={messages.auth.login.title}>
      {activada !== undefined && <Alert tone="success">{messages.auth.login.activated}</Alert>}
      <LoginForm />
    </AuthLayout>
  );
}
